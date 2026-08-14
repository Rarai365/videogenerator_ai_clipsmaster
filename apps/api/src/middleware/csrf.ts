import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// These endpoints run before any CSRF cookie could exist (there's no prior
// session to protect) - register/login/refresh/password-reset are exempt.
// Every other state-changing route (including logout and change-password)
// requires the double-submit token once a session exists.
const CSRF_EXEMPT_PATHS = new Set([
  "/api/auth/register",
  "/api/auth/login",
  "/api/auth/refresh",
  "/api/auth/password-reset/request",
  "/api/auth/password-reset/confirm",
]);

// Double-submit cookie pattern: the cookie is httpOnly:false (JS-readable so
// the SPA can echo it back as a header) but signed, so an attacker who can't
// read the cookie (cross-origin) can't produce a valid header value either.
function sign(value: string): string {
  return crypto.createHmac("sha256", env.CSRF_SECRET).update(value).digest("hex");
}

export function issueCsrfCookie(res: Response): string {
  const raw = crypto.randomBytes(24).toString("hex");
  const token = `${raw}.${sign(raw)}`;
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    domain: env.COOKIE_DOMAIN,
    maxAge: 24 * 60 * 60 * 1000,
  });
  return token;
}

export function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method) || CSRF_EXEMPT_PATHS.has(req.path)) {
    next();
    return;
  }
  const cookieToken = req.cookies?.[CSRF_COOKIE] as string | undefined;
  const headerToken = req.header(CSRF_HEADER);

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    res.status(403).json({ error: "CSRF token validation failed." });
    return;
  }
  const [raw, signature] = cookieToken.split(".");
  if (!raw || sign(raw) !== signature) {
    res.status(403).json({ error: "CSRF token validation failed." });
    return;
  }
  next();
}
