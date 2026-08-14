import { mkdir } from "node:fs/promises";
import { env } from "./config/env.js";
import { startVideoProcessingWorker } from "./workers/videoProcessingWorker.js";
import { startClipRenderingWorker } from "./workers/clipRenderingWorker.js";
import { startExportWorker } from "./workers/exportWorker.js";
import { startPublishingWorker } from "./workers/publishingWorker.js";
import { startAnalyticsSyncWorker, scheduleAnalyticsSweep } from "./workers/analyticsSyncWorker.js";

async function main() {
  await mkdir(env.TMP_DIR, { recursive: true });

  const workers = [
    startVideoProcessingWorker(),
    startClipRenderingWorker(),
    startExportWorker(),
    startPublishingWorker(),
    startAnalyticsSyncWorker(),
  ];

  for (const worker of workers) {
    worker.on("failed", (job, err) => {
      console.error(`[worker] job ${job?.id} (${job?.queueName}) failed:`, err.message);
    });
    worker.on("completed", (job) => {
      console.log(`[worker] job ${job.id} (${job.queueName}) completed`);
    });
  }

  await scheduleAnalyticsSweep();

  console.log(`[worker] started ${workers.length} queue consumers (concurrency=${env.WORKER_CONCURRENCY})`);

  const shutdown = async (signal: string) => {
    console.log(`[worker] received ${signal}, shutting down gracefully...`);
    await Promise.all(workers.map((w) => w.close()));
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("[worker] fatal startup error:", err);
  process.exit(1);
});
