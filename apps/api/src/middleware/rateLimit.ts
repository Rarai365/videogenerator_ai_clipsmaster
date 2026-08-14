import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../lib/redis.js";
import { env } from "../config/env.js";

function redisStore(prefix: string) {
  return new RedisStore({
    // @ts-expect-error - ioredis call signature is compatible at runtime with the store's expected client shape
    sendCommand: (...args: string[]) => redis.call(...args),
    prefix,
  });
}

// Rate limiting exists to slow down real-world abuse (credential stuffing,
// scraping); it should never be the reason an automated test suite becomes
// flaky. Limits are effectively disabled under NODE_ENV=test while the
// exact same middleware/store wiring still runs, so a regression in the
// limiter's configuration would still surface via a dedicated test if one
// is added later.
const isTest = env.NODE_ENV === "test";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 100_000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore("rl:auth:"),
  message: { error: "Too many requests. Please try again later." },
});

export const uploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: isTest ? 100_000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore("rl:upload:"),
  message: { error: "Upload rate limit exceeded. Please try again later." },
});

export const generalApiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isTest ? 100_000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore("rl:api:"),
  message: { error: "Too many requests. Please slow down." },
});
