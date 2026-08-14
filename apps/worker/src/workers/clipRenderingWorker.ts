import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Worker, type Job } from "bullmq";
import { QUEUE_NAMES } from "@clipforge/shared";
import type { ClipRenderJobPayload } from "@clipforge/shared";
import { prisma } from "../lib/prisma.js";
import { storage } from "../lib/storage.js";
import { env } from "../config/env.js";
import { createRedisConnection } from "../lib/redis.js";
import { renderClipById } from "../pipeline/clipRenderer.js";

async function processClipRender(job: Job<ClipRenderJobPayload>): Promise<void> {
  const clip = await prisma.clip.findUniqueOrThrow({
    where: { id: job.data.clipId },
    include: { video: true },
  });

  const workDir = path.join(env.TMP_DIR, "clip-render", randomUUID());
  await mkdir(workDir, { recursive: true });
  const localVideoPath = path.join(workDir, `source${path.extname(clip.video.originalFileName)}`);

  try {
    const buffer = await storage.getObjectBuffer({
      bucket: clip.video.storageBucket,
      key: clip.video.storageKey,
    });
    await writeFile(localVideoPath, buffer);
    await renderClipById(clip.id, localVideoPath);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export function startClipRenderingWorker(): Worker<ClipRenderJobPayload> {
  return new Worker<ClipRenderJobPayload>(QUEUE_NAMES.CLIP_RENDERING, processClipRender, {
    connection: createRedisConnection(),
    concurrency: env.WORKER_CONCURRENCY,
  });
}
