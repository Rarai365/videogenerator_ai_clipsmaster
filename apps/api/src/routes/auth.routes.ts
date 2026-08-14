import { Router } from "express";
import {
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
} from "@clipforge/shared";
import { validateBody } from "../middleware/validate.js";
import { authRateLimiter } from "../middleware/rateLimit.js";
import { issueCsrfCookie } from "../middleware/csrf.js";
import { requireAuth } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import {
  changePassword,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPassword,
  revokeRefreshToken,
  rotateRefreshToken,
} from "../services/authService.js";
import { z } from "zod";

export const authRouter = Router();

const REFRESH_COOKIE = "refresh_token";

function setRefreshCookie(res: import("express").Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    domain: env.COOKIE_DOMAIN,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: "/api/auth",
  });
}

function publicUser(user: { id: string; email: string; name: string; role: string }) {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

authRouter.post("/register", authRateLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const { user, verificationToken } = await registerUser(req.body);
    issueCsrfCookie(res);
    // No email adapter is wired up by default in local development - the
    // verification link is returned directly so the flow is testable without
    // credentials. In production this must be sent via email only.
    res.status(201).json({
      user: publicUser(user),
      devOnlyVerificationToken: env.NODE_ENV === "production" ? undefined : verificationToken,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const ipAddress = req.ip ?? "unknown";
    const { user, accessToken, refreshToken } = await loginUser({ ...req.body, ipAddress });
    setRefreshCookie(res, refreshToken);
    issueCsrfCookie(res);
    res.json({ user: publicUser(user), accessToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/refresh", async (req, res, next) => {
  try {
    const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!presented) {
      res.status(401).json({ error: "No refresh token present." });
      return;
    }
    const { user, accessToken, refreshToken } = await rotateRefreshToken(presented);
    setRefreshCookie(res, refreshToken);
    issueCsrfCookie(res);
    res.json({ user: publicUser(user), accessToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (presented) await revokeRefreshToken(presented);
    res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  "/password-reset/request",
  authRateLimiter,
  validateBody(requestPasswordResetSchema),
  async (req, res, next) => {
    try {
      const { token } = await requestPasswordReset(req.body.email);
      res.json({
        message: "If an account exists for this email, a reset link has been sent.",
        devOnlyResetToken: env.NODE_ENV === "production" ? undefined : token,
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  "/password-reset/confirm",
  authRateLimiter,
  validateBody(resetPasswordSchema),
  async (req, res, next) => {
    try {
      await resetPassword({ token: req.body.token, newPassword: req.body.newPassword });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Za-z]/)
    .regex(/[0-9]/),
});

authRouter.patch(
  "/change-password",
  requireAuth,
  authRateLimiter,
  validateBody(changePasswordSchema),
  async (req, res, next) => {
    try {
      await changePassword({
        userId: req.user!.sub,
        currentPassword: req.body.currentPassword,
        newPassword: req.body.newPassword,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.sub } });
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});
