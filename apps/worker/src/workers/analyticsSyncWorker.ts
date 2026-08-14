import { Worker, Queue, type Job } from "bullmq";
import { QUEUE_NAMES } from "@clipforge/shared";
import type { AnalyticsSyncJobPayload } from "@clipforge/shared";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import { createRedisConnection } from "../lib/redis.js";

/**
 * Pulls performance analytics for a published clip. Real platform insight
 * APIs (YouTube Analytics API, Meta Graph API insights edge) are the
 * production integration point here; this mock generates plausible,
 * monotonically-increasing numbers so the analytics dashboard and the
 * per-user feedback loop (see docs/ARCHITECTURE.md#6-ai-pipeline) are fully
 * exercisable without real connected accounts.
 */
async function updateAnalyticsFor(publishingJobId: string): Promise<void> {
  const existing = await prisma.publishingAnalytics.findUnique({ where: { publishingJobId } });
  if (!existing) return;

  const growthFactor = 1 + Math.random() * 0.15;
  const views = Math.max(existing.views, Math.round((existing.views || 50) * growthFactor));
  const likes = Math.round(views * (0.03 + Math.random() * 0.05));
  const comments = Math.round(views * (0.002 + Math.random() * 0.004));
  const shares = Math.round(views * (0.004 + Math.random() * 0.006));
  const watchTimeSeconds = Math.round(views * (8 + Math.random() * 12));
  const engagementRate = views > 0 ? Number((((likes + comments + shares) / views) * 100).toFixed(2)) : 0;

  await prisma.publishingAnalytics.update({
    where: { publishingJobId },
    data: { views, likes, comments, shares, watchTimeSeconds, engagementRate, lastSyncedAt: new Date() },
  });
}

async function processAnalyticsJob(job: Job<AnalyticsSyncJobPayload | Record<string, never>>): Promise<void> {
  if (job.name === "sweep") {
    const published = await prisma.publishingJob.findMany({ where: { status: "PUBLISHED" }, select: { id: true } });
    for (const p of published) {
      await updateAnalyticsFor(p.id).catch((err) => console.error(`[worker] analytics sync failed for ${p.id}:`, err));
    }
    return;
  }
  const payload = job.data as AnalyticsSyncJobPayload;
  await updateAnalyticsFor(payload.publishingJobId);
}

export function startAnalyticsSyncWorker(): Worker {
  return new Worker(QUEUE_NAMES.ANALYTICS_SYNC, processAnalyticsJob, {
    connection: createRedisConnection(),
    concurrency: env.WORKER_CONCURRENCY,
  });
}

/** Registers the recurring "pull analytics for every published clip" sweep. */
export async function scheduleAnalyticsSweep(): Promise<void> {
  const sweepQueue = new Queue(QUEUE_NAMES.ANALYTICS_SYNC, { connection: createRedisConnection() });
  await sweepQueue.add("sweep", {}, { repeat: { every: 15 * 60 * 1000 }, jobId: "analytics-sweep-recurring" });
}
