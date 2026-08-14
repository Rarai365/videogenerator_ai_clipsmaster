import type { NextFunction, Request, Response } from "express";
import { AuthError } from "../services/authService.js";
import { env } from "../config/env.js";

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode = 400,
  ) {
    super(message);
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (err instanceof AuthError || err instanceof ApiError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  // Never leak stack traces or internal details in production responses;
  // never log secrets (request bodies for auth routes are excluded by morgan
  // config in app.ts).
  console.error("Unhandled error:", err);
  res.status(500).json({
    error: "An unexpected error occurred.",
    ...(env.NODE_ENV !== "production" && err instanceof Error ? { detail: err.message } : {}),
  });
}
