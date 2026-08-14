import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import { generateOpaqueToken, sha256Hex } from "../lib/crypto.js";
import { recordAuditLog } from "./auditService.js";

const BCRYPT_COST = 12;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const FAILED_LOGIN_WINDOW_MINUTES = 15;

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode = 401,
  ) {
    super(message);
  }
}

export interface AccessTokenPayload {
  sub: string; // userId
  role: string;
  email: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_TTL_SECONDS });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
}

export async function registerUser(input: { email: string; password: string; name: string }) {
  const existing = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
  if (existing) {
    throw new AuthError("An account with this email already exists.", 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  const freePlan = await prisma.subscriptionPlan.findUnique({ where: { key: "free" } });

  const user = await prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      passwordHash,
      name: input.name,
    },
  });

  if (freePlan) {
    await prisma.subscription.create({
      data: {
        userId: user.id,
        planId: freePlan.id,
        status: "TRIALING",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  const verificationToken = generateOpaqueToken();
  await prisma.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256Hex(verificationToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  await recordAuditLog({ userId: user.id, action: "auth.register" });

  // In production this is sent via a transactional email provider; in
  // local/dev the caller (route handler) can log or return it directly since
  // no email adapter is configured out of the box (see docs/AUTHENTICATION.md).
  return { user, verificationToken };
}

async function assertNotRateLimited(email: string, ipAddress: string): Promise<void> {
  const since = new Date(Date.now() - FAILED_LOGIN_WINDOW_MINUTES * 60 * 1000);
  const recentFailures = await prisma.loginAttempt.count({
    where: { email: email.toLowerCase(), success: false, createdAt: { gte: since } },
  });
  if (recentFailures >= MAX_FAILED_LOGIN_ATTEMPTS) {
    throw new AuthError(
      "Too many failed login attempts. Please try again later or reset your password.",
      429,
    );
  }
  void ipAddress;
}

export async function loginUser(input: { email: string; password: string; ipAddress: string }) {
  const email = input.email.toLowerCase();
  await assertNotRateLimited(email, input.ipAddress);

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user ? await bcrypt.compare(input.password, user.passwordHash) : false;

  await prisma.loginAttempt.create({
    data: { userId: user?.id, email, success: valid, ipAddress: input.ipAddress },
  });

  if (!user || !valid) {
    throw new AuthError("Invalid email or password.", 401);
  }
  if (user.isSuspended) {
    throw new AuthError("This account has been suspended.", 403);
  }

  const accessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
  const refreshToken = generateOpaqueToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  });

  await recordAuditLog({ userId: user.id, action: "auth.login", ipAddress: input.ipAddress });

  return { user, accessToken, refreshToken };
}

export async function rotateRefreshToken(presentedToken: string) {
  const tokenHash = sha256Hex(presentedToken);
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    // Reuse of a revoked/expired token is a strong signal of theft - revoke
    // all sessions for that user defensively when a userId is known.
    if (existing?.userId) {
      await prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    throw new AuthError("Invalid or expired refresh token.", 401);
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: existing.userId } });
  const newRefreshToken = generateOpaqueToken();
  const newTokenHash = sha256Hex(newRefreshToken);

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), replacedByTokenHash: newTokenHash },
    }),
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: newTokenHash,
        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
      },
    }),
  ]);

  const accessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
  return { user, accessToken, refreshToken: newRefreshToken };
}

export async function revokeRefreshToken(presentedToken: string): Promise<void> {
  const tokenHash = sha256Hex(presentedToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) {
    // Do not reveal whether the account exists.
    return { token: null as string | null };
  }
  const token = generateOpaqueToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256Hex(token),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  await recordAuditLog({ userId: user.id, action: "auth.password_reset_requested" });
  return { token };
}

export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: input.userId } });
  const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!valid) throw new AuthError("Current password is incorrect.", 400);

  const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_COST);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  await recordAuditLog({ userId: user.id, action: "auth.password_changed" });
}

export async function resetPassword(input: { token: string; newPassword: string }): Promise<void> {
  const tokenHash = sha256Hex(input.token);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AuthError("This password reset link is invalid or has expired.", 400);
  }

  const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_COST);
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    // Revoking all refresh tokens forces re-login everywhere after a reset.
    prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAuditLog({ userId: record.userId, action: "auth.password_reset_completed" });
}
