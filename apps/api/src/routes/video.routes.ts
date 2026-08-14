import { randomUUID } from "node:crypto";
import { Router } from "express";
import { initiateVideoUploadSchema } from "@clipforge/shared";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { uploadRateLimiter } from "../middleware/rateLimit.js";
import { prisma } from "../lib/prisma.js";
import { storage, BUCKETS } from "../lib/storage.js";
import { env } from "../config/env.js";
import { ApiError } from "../middleware/errorHandler.js";
import { assertWithinLimit } from "../services/usageService.js";
import { videoProcessingQueue } from "../lib/queues.js";
import { recordAuditLog } from "../services/auditService.js";

export const videoRouter = Router();
videoRouter.use(requireAuth);

const ALLOWED_EXTENSIONS = new Set(["mp4", "mov", "webm", "mkv"]);

videoRouter.post(
  "/initiate-upload",
  uploadRateLimiter,
  validateBody(initiateVideoUploadSchema),
  async (req, res, next) => {
    try {
      const { fileName, fileSizeBytes, mimeType, projectId } = req.body;

      if (fileSizeBytes > env.MAX_UPLOAD_BYTES) {
        throw new ApiError(
          `File exceeds the maximum upload size of ${Math.round(env.MAX_UPLOAD_BYTES / (1024 * 1024 * 1024))}GB.`,
          413,
        );
      }
      const extension = fileName.split(".").pop()?.toLowerCase();
      if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
        throw new ApiError("Unsupported file extension. Allowed: mp4, mov, webm, mkv.", 415);
      }

      await assertWithinLimit(req.user!.sub, "STORAGE_BYTES", fileSizeBytes);

      if (projectId) {
        const project = await prisma.project.findFirst({
          where: { id: projectId, userId: req.user!.sub },
        });
        if (!project) throw new ApiError("Project not found.", 404);
      }

      const videoId = randomUUID();
      const storageKey = `${req.user!.sub}/${videoId}/original.${extension}`;

      const video = await prisma.video.create({
        data: {
          id: videoId,
          userId: req.user!.sub,
          projectId: projectId ?? null,
          originalFileName: fileName,
          storageBucket: BUCKETS.originals,
          storageKey,
          fileSizeBytes: BigInt(fileSizeBytes),
          mimeType,
          status: "UPLOADING",
        },
      });

      const uploadUrl = await storage.getUploadUrl(
        { bucket: BUCKETS.originals, key: storageKey },
        { contentType: mimeType, expiresInSeconds: 3600 },
      );

      res.status(201).json({ video, uploadUrl, targetDurations: req.body.targetDurations });
    } catch (err) {
      next(err);
    }
  },
);

videoRouter.post("/:id/complete-upload", async (req, res, next) => {
  try {
    const video = await prisma.video.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
    });
    if (!video) throw new ApiError("Video not found.", 404);

    await prisma.video.update({ where: { id: video.id }, data: { status: "PROCESSING" } });

    const targetDurations: number[] = Array.isArray(req.body?.targetDurations)
      ? req.body.targetDurations
      : [30, 60];

    const job = await prisma.processingJob.create({
      data: { videoId: video.id, status: "QUEUED", currentStage: "queued", progressPct: 0 },
    });

    await videoProcessingQueue.add(
      "process-video",
      { processingJobId: job.id, videoId: video.id, targetDurations },
      { attempts: 3, backoff: { type: "exponential", delay: 5000 } },
    );

    await recordAuditLog({ userId: req.user!.sub, action: "video.upload_completed", targetType: "Video", targetId: video.id });

    res.status(202).json({ job });
  } catch (err) {
    next(err);
  }
});

videoRouter.get("/", async (req, res, next) => {
  try {
    const videos = await prisma.video.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: "desc" },
      include: { metadata: true, processingJobs: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    res.json({ videos });
  } catch (err) {
    next(err);
  }
});

videoRouter.get("/:id", async (req, res, next) => {
  try {
    const video = await prisma.video.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
      include: {
        metadata: true,
        processingJobs: { orderBy: { createdAt: "desc" } },
        clips: { include: { score: true, categories: true, metadata: true } },
      },
    });
    if (!video) throw new ApiError("Video not found.", 404);
    res.json({ video });
  } catch (err) {
    next(err);
  }
});

videoRouter.get("/:id/jobs/:jobId/events", async (req, res, next) => {
  try {
    const job = await prisma.processingJob.findFirst({
      where: { id: req.params.jobId, videoId: req.params.id, video: { userId: req.user!.sub } },
      include: { events: { orderBy: { createdAt: "asc" } } },
    });
    if (!job) throw new ApiError("Processing job not found.", 404);
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

videoRouter.delete("/:id", async (req, res, next) => {
  try {
    const video = await prisma.video.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!video) throw new ApiError("Video not found.", 404);
    await storage.deletePrefix(video.storageBucket, `${req.user!.sub}/${video.id}/`);
    await prisma.video.delete({ where: { id: video.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
