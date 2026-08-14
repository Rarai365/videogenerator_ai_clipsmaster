import { randomUUID } from "node:crypto";
import { Router } from "express";
import { updateEditConfigSchema } from "@clipforge/shared";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { prisma } from "../lib/prisma.js";
import { ApiError } from "../middleware/errorHandler.js";
import { storage, BUCKETS } from "../lib/storage.js";
import { clipRenderingQueue } from "../lib/queues.js";
import { assertWithinLimit, recordUsage } from "../services/usageService.js";

export const clipRouter = Router();
clipRouter.use(requireAuth);

const CLIP_INCLUDE = {
  score: true,
  categories: true,
  metadata: true,
  musicRecs: { orderBy: { rank: "asc" as const } },
  editConfig: true,
  captionSet: { include: { words: true } },
};

clipRouter.get("/", async (req, res, next) => {
  try {
    const { category, minScore, maxDurationSec, minDurationSec, status, projectId, favoriteOnly } =
      req.query as Record<string, string | undefined>;

    const clips = await prisma.clip.findMany({
      where: {
        userId: req.user!.sub,
        ...(status ? { status: status.toUpperCase() as never } : {}),
        ...(projectId ? { projectId } : {}),
        ...(favoriteOnly === "true" ? { isFavorite: true } : {}),
        ...(category ? { categories: { some: { label: category } } } : {}),
        ...(minScore ? { score: { overall: { gte: Number(minScore) } } } : {}),
      },
      include: CLIP_INCLUDE,
      orderBy: { createdAt: "desc" },
    });

    const filtered = clips.filter((clip) => {
      const durationSec = (clip.endMs - clip.startMs) / 1000;
      if (minDurationSec && durationSec < Number(minDurationSec)) return false;
      if (maxDurationSec && durationSec > Number(maxDurationSec)) return false;
      return true;
    });

    res.json({ clips: filtered });
  } catch (err) {
    next(err);
  }
});

clipRouter.get("/:id", async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
      include: CLIP_INCLUDE,
    });
    if (!clip) throw new ApiError("Clip not found.", 404);
    res.json({ clip });
  } catch (err) {
    next(err);
  }
});

clipRouter.get("/:id/playback-url", async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    if (!clip.storageBucket || !clip.storageKey) {
      res.json({ playbackUrl: null, thumbnailUrl: null });
      return;
    }
    const playbackUrl = await storage.getDownloadUrl(
      { bucket: clip.storageBucket, key: clip.storageKey },
      { expiresInSeconds: 900 },
    );
    const thumbnailUrl = clip.thumbnailStorageKey
      ? await storage.getDownloadUrl(
          { bucket: BUCKETS.thumbnails, key: clip.thumbnailStorageKey },
          { expiresInSeconds: 900 },
        )
      : null;
    res.json({ playbackUrl, thumbnailUrl });
  } catch (err) {
    next(err);
  }
});

clipRouter.patch("/:id/favorite", async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    const updated = await prisma.clip.update({
      where: { id: clip.id },
      data: { isFavorite: !clip.isFavorite },
    });
    res.json({ clip: updated });
  } catch (err) {
    next(err);
  }
});

clipRouter.patch("/:id/rename", async (req, res, next) => {
  try {
    const title = String(req.body?.title ?? "").slice(0, 200);
    if (!title) throw new ApiError("Title is required.", 400);
    const clip = await prisma.clip.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    await prisma.clipMetadata.update({ where: { clipId: clip.id }, data: { title } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

clipRouter.patch("/:id/project", async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    const updated = await prisma.clip.update({
      where: { id: clip.id },
      data: { projectId: req.body?.projectId ?? null },
    });
    res.json({ clip: updated });
  } catch (err) {
    next(err);
  }
});

clipRouter.put("/:id/edit-config", validateBody(updateEditConfigSchema), async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
      include: { editConfig: true, metadata: true },
    });
    if (!clip) throw new ApiError("Clip not found.", 404);

    const body = req.body;
    await prisma.editConfig.update({
      where: { clipId: clip.id },
      data: {
        ...(body.trimStartMs !== undefined ? { trimStartMs: body.trimStartMs } : {}),
        ...(body.trimEndMs !== undefined ? { trimEndMs: body.trimEndMs } : {}),
        ...(body.aspectRatio !== undefined ? { aspectRatio: body.aspectRatio } : {}),
        ...(body.cropKeyframes !== undefined ? { cropKeyframes: body.cropKeyframes } : {}),
        ...(body.captionStyleId !== undefined ? { captionStyleId: body.captionStyleId } : {}),
        ...(body.captionFont !== undefined ? { captionFont: body.captionFont } : {}),
        ...(body.captionColor !== undefined ? { captionColor: body.captionColor } : {}),
        ...(body.captionHighlightMode !== undefined
          ? { captionHighlightMode: body.captionHighlightMode }
          : {}),
        ...(body.textOverlays !== undefined ? { textOverlays: body.textOverlays } : {}),
        ...(body.musicTrackId !== undefined ? { musicTrackId: body.musicTrackId } : {}),
        ...(body.musicVolumePercent !== undefined ? { musicVolumePercent: body.musicVolumePercent } : {}),
        ...(body.originalAudioVolumePercent !== undefined
          ? { originalAudioVolumePercent: body.originalAudioVolumePercent }
          : {}),
        ...(body.mutedRangesMs !== undefined ? { mutedRangesMs: body.mutedRangesMs } : {}),
      },
    });

    if (body.title || body.hook || body.description || body.hashtags) {
      await prisma.clipMetadata.update({
        where: { clipId: clip.id },
        data: {
          ...(body.title ? { title: body.title } : {}),
          ...(body.description ? { description: body.description } : {}),
          ...(body.hashtags ? { hashtags: body.hashtags } : {}),
          ...(body.hook
            ? {
                hooks: [body.hook, ...((clip.metadata?.hooks as string[] | undefined) ?? []).slice(1)],
              }
            : {}),
        },
      });
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

clipRouter.post("/:id/re-render", async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    await prisma.clip.update({ where: { id: clip.id }, data: { status: "PENDING" } });
    await clipRenderingQueue.add("render-clip", { clipId: clip.id }, { attempts: 2 });
    res.status(202).json({ success: true });
  } catch (err) {
    next(err);
  }
});

clipRouter.post("/:id/duplicate", async (req, res, next) => {
  try {
    const original = await prisma.clip.findFirst({
      where: { id: req.params.id, userId: req.user!.sub },
      include: { metadata: true, editConfig: true, categories: true },
    });
    if (!original) throw new ApiError("Clip not found.", 404);

    await assertWithinLimit(req.user!.sub, "CLIPS_GENERATED", 1);

    const newClipId = randomUUID();
    const duplicate = await prisma.clip.create({
      data: {
        id: newClipId,
        videoId: original.videoId,
        userId: original.userId,
        projectId: original.projectId,
        parentClipId: original.id,
        startMs: original.startMs,
        endMs: original.endMs,
        targetDurationSec: original.targetDurationSec,
        status: "PENDING",
        rationale: original.rationale,
        transcriptExcerpt: original.transcriptExcerpt,
        categories: {
          create: original.categories.map((c) => ({ label: c.label, confidence: c.confidence })),
        },
        metadata: original.metadata
          ? {
              create: {
                title: `${original.metadata.title} (copy)`,
                hooks: original.metadata.hooks as object,
                description: original.metadata.description,
                caption: original.metadata.caption,
                hashtags: original.metadata.hashtags as object,
                quoteText: original.metadata.quoteText,
                quoteVerified: original.metadata.quoteVerified,
                keywords: original.metadata.keywords as object,
                whyItWorks: original.metadata.whyItWorks,
              },
            }
          : undefined,
        editConfig: original.editConfig
          ? {
              create: {
                trimStartMs: original.editConfig.trimStartMs,
                trimEndMs: original.editConfig.trimEndMs,
                aspectRatio: original.editConfig.aspectRatio,
                cropKeyframes: original.editConfig.cropKeyframes as object,
                captionStyleId: original.editConfig.captionStyleId,
                captionFont: original.editConfig.captionFont,
                captionColor: original.editConfig.captionColor,
                captionHighlightMode: original.editConfig.captionHighlightMode,
                textOverlays: original.editConfig.textOverlays as object,
                musicTrackId: original.editConfig.musicTrackId,
                musicVolumePercent: original.editConfig.musicVolumePercent,
                originalAudioVolumePercent: original.editConfig.originalAudioVolumePercent,
                mutedRangesMs: original.editConfig.mutedRangesMs as object,
              },
            }
          : undefined,
      },
    });

    await recordUsage(req.user!.sub, "CLIPS_GENERATED", 1);
    await clipRenderingQueue.add("render-clip", { clipId: duplicate.id }, { attempts: 2 });
    res.status(201).json({ clip: duplicate });
  } catch (err) {
    next(err);
  }
});

clipRouter.delete("/:id", async (req, res, next) => {
  try {
    const clip = await prisma.clip.findFirst({ where: { id: req.params.id, userId: req.user!.sub } });
    if (!clip) throw new ApiError("Clip not found.", 404);
    if (clip.storageKey) {
      await storage.deleteObject({ bucket: clip.storageBucket ?? BUCKETS.clips, key: clip.storageKey });
    }
    await prisma.clip.delete({ where: { id: clip.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
