import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import ffmpeg from "fluent-ffmpeg";
import { Worker, type Job } from "bullmq";
import { prisma } from "../lib/prisma.js";
import { storage, BUCKETS } from "../lib/storage.js";
import { env } from "../config/env.js";
import { createRedisConnection } from "../lib/redis.js";
import { validateRenderedOutput } from "../media/ffmpeg.js";

interface ExportJobPayload {
  exportId: string;
}

function transcodeForExport(
  inputPath: string,
  outputPath: string,
  opts: { width: number; height: number; fps: number; bitrateKbps: number; watermark: boolean },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const command = ffmpeg(inputPath).videoFilters([`scale=${opts.width}:${opts.height}`]);
    if (opts.watermark) {
      command.videoFilters([
        "drawtext=text='Made with ClipForge':fontcolor=white@0.55:fontsize=20:x=w-tw-16:y=h-th-16",
      ]);
    }
    command
      .outputOptions([
        "-r", `${opts.fps}`,
        "-b:v", `${opts.bitrateKbps}k`,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-c:a", "aac",
        "-pix_fmt", "yuv420p",
      ])
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
}

async function processExport(job: Job<ExportJobPayload>): Promise<void> {
  const exportRecord = await prisma.export.findUniqueOrThrow({
    where: { id: job.data.exportId },
    include: { clip: true },
  });

  await prisma.export.update({ where: { id: exportRecord.id }, data: { status: "RUNNING" } });

  const workDir = path.join(env.TMP_DIR, "export", randomUUID());
  await mkdir(workDir, { recursive: true });

  try {
    if (!exportRecord.clip.storageBucket || !exportRecord.clip.storageKey) {
      throw new Error("Source clip has not finished rendering yet.");
    }
    const inputPath = path.join(workDir, "input.mp4");
    const outputPath = path.join(workDir, "export.mp4");
    const buffer = await storage.getObjectBuffer({
      bucket: exportRecord.clip.storageBucket,
      key: exportRecord.clip.storageKey,
    });
    await writeFile(inputPath, buffer);

    await transcodeForExport(inputPath, outputPath, {
      width: exportRecord.resolutionWidth,
      height: exportRecord.resolutionHeight,
      fps: exportRecord.fps,
      bitrateKbps: exportRecord.bitrateKbps,
      watermark: exportRecord.watermark,
    });

    const validation = await validateRenderedOutput(outputPath);
    if (!validation.valid) throw new Error(`Export failed validation: ${validation.reason}`);

    const key = `${exportRecord.userId}/${exportRecord.clipId}/exports/${exportRecord.id}.mp4`;
    const outputBuffer = await import("node:fs/promises").then((m) => m.readFile(outputPath));
    await storage.putObject({ bucket: BUCKETS.exports, key }, outputBuffer, "video/mp4");
    const fileStat = await stat(outputPath);

    await prisma.export.update({
      where: { id: exportRecord.id },
      data: {
        status: "COMPLETED",
        storageBucket: BUCKETS.exports,
        storageKey: key,
        fileSizeBytes: BigInt(fileStat.size),
        completedAt: new Date(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed.";
    await prisma.export.update({
      where: { id: exportRecord.id },
      data: { status: "FAILED", errorMessage: message },
    });
    throw err;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export function startExportWorker(): Worker<ExportJobPayload> {
  return new Worker<ExportJobPayload>("clip-export", processExport, {
    connection: createRedisConnection(),
    concurrency: env.WORKER_CONCURRENCY,
  });
}
