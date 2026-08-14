import { Worker, type Job } from "bullmq";
import { QUEUE_NAMES } from "@clipforge/shared";
import type { PublishingJobPayload } from "@clipforge/shared";
import { prisma } from "../lib/prisma.js";
import { storage } from "../lib/storage.js";
import { env } from "../config/env.js";
import { createRedisConnection } from "../lib/redis.js";
import { decryptSecret } from "../lib/crypto.js";
import {
  MetaPublishAdapter,
  MockPublishAdapter,
  YouTubePublishAdapter,
  type SocialPublishAdapter,
} from "../services/socialPublishAdapters.js";

function resolveAdapter(platform: string, externalAccountId: string): SocialPublishAdapter {
  if (externalAccountId.startsWith("mock-")) return new MockPublishAdapter();
  if (platform === "YOUTUBE") return new YouTubePublishAdapter();
  if (platform === "FACEBOOK" || platform === "INSTAGRAM") return new MetaPublishAdapter(externalAccountId);
  return new MockPublishAdapter();
}

async function processPublishingJob(job: Job<PublishingJobPayload>): Promise<void> {
  const publishingJob = await prisma.publishingJob.findUniqueOrThrow({
    where: { id: job.data.publishingJobId },
    include: { clip: true, socialAccount: true },
  });

  await prisma.publishingJob.update({ where: { id: publishingJob.id }, data: { status: "PUBLISHING" } });

  try {
    if (!publishingJob.clip.storageBucket || !publishingJob.clip.storageKey) {
      throw new Error("Clip has not finished rendering yet.");
    }
    const videoDownloadUrl = await storage.getDownloadUrl(
      { bucket: publishingJob.clip.storageBucket, key: publishingJob.clip.storageKey },
      { expiresInSeconds: 3600 },
    );
    const accessToken = decryptSecret(publishingJob.socialAccount.accessTokenEnc);
    const adapter = resolveAdapter(publishingJob.socialAccount.platform, publishingJob.socialAccount.externalAccountId);

    const result = await adapter.publish({
      accessToken,
      videoDownloadUrl,
      title: publishingJob.title,
      caption: publishingJob.caption,
      hashtags: publishingJob.hashtags as unknown as string[],
    });

    await prisma.publishingJob.update({
      where: { id: publishingJob.id },
      data: { status: "PUBLISHED", publishedAt: new Date(), externalPostId: result.externalPostId },
    });
    await prisma.publishingAnalytics.upsert({
      where: { publishingJobId: publishingJob.id },
      update: {},
      create: { publishingJobId: publishingJob.id },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Publishing failed.";
    await prisma.publishingJob.update({
      where: { id: publishingJob.id },
      data: { status: "FAILED", errorMessage: message },
    });
    throw err;
  }
}

export function startPublishingWorker(): Worker<PublishingJobPayload> {
  return new Worker<PublishingJobPayload>(QUEUE_NAMES.PUBLISHING, processPublishingJob, {
    connection: createRedisConnection(),
    concurrency: env.WORKER_CONCURRENCY,
  });
}
