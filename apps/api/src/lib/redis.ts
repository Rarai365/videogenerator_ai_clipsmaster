import { Redis as IORedis } from "ioredis";
import { env } from "../config/env.js";

// BullMQ requires maxRetriesPerRequest: null on its own connections; this
// shared client is fine for caching/rate-limiting use.
export const redis = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

export function createQueueRedisConnection() {
  return new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
}
