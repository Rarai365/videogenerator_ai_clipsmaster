import { Router } from "express";
import { createExportSchema } from "@clipforge/shared";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../middleware/errorHandler.js";
import { storage } from "../lib/storage.js";
import { Queue } from "bullmq";
import { createQueueRedisConnection } from "../lib/redis.js";

export const exportRouter = Router();
exportRouter.use(requireAuth);

// Export rendering shares the clip-rendering worker pool via a dedicated
// queue so heavy re-encodes don't block clip generation throughput.
const exportQueue = new Queue<{ exportId: string }>("clip-export", {
  connection: createQueueRedisConnection(),
});

const PRESETS: Record<
  string,
  { width: number; height: number; fps: number; bitrateKbps: number }
> = {
  instagram_reels: { width: 1080, height: 1920, fps: 30, bitrateKbps: 8000 },
  tiktok: { width: 1080, height: 1920, fps: 30, bitrateKbps: 8000 },
  youtube_shorts: { width: 1080, height: 1920, fps: 30, bitrateKbps: 10000 },
  facebook_reels: { width: 1080, height: 1920, fps: 30, bitrateKbps: 8000 },
  custom: { width: 1080, height: 1920, fps: 30, bitrateKbps: 8000 },
};

exportRouter.post("/", validateBody(createExportSchema), async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({
      where: { id: req.body.clipId, userId: req.user!.sub },
    });
    if (!clip) throw new ApiError("Clip not found.", 404);
    if (clip.status !== "READY") throw new ApiError("Clip is not ready to export yet.", 409);

    const base = PRESETS[req.body.preset] ?? PRESETS.custom!;
    const exportRecord = await prisma.export.create({
      data: {
        clipId: clip.id,
        userId: req.user!.sub,
        preset: req.body.preset,
        resolutionWidth: req.body.resolutionWidth ?? base.width,
        resolutionHeight: req.body.resolutionHeight ?? base.height,
        fps: req.body.fps ?? base.fps,
        bitrateKbps: req.body.bitrateKbps ?? base.bitrateKbps,
        watermark: req.body.watermark,
        burnInCaptions: req.body.burnInCaptions,
        status: "QUEUED",
      },
    });

    await exportQueue.add("render-export", { exportId: exportRecord.id }, { attempts: 2 });
    res.status(202).json({ export: exportRecord });
  } catch (err) {
    next(err);
  }
});

exportRouter.get("/", async (req, res, next) => {
  try {
    const exports = await prisma.export.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: "desc" },
    });
    res.json({ exports });
  } catch (err) {
    next(err);
  }
});

exportRouter.get("/:id", async (req, res, next) => {
  try {
    const exportRecord = await prisma.export.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    });
    if (!exportRecord) throw new ApiError("Export not found.", 404);

    let downloadUrl: string | null = null;
    if (exportRecord.status === "COMPLETED" && exportRecord.storageBucket && exportRecord.storageKey) {
      downloadUrl = await storage.getDownloadUrl(
        { bucket: exportRecord.storageBucket, key: exportRecord.storageKey },
        { expiresInSeconds: 900 },
      );
    }
    res.json({ export: exportRecord, downloadUrl });
  } catch (err) {
    next(err);
  }
});
