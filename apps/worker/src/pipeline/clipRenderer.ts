import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { storage, BUCKETS } from "../lib/storage.js";
import { env } from "../config/env.js";
import { probeFile, generateThumbnail, renderClip, validateRenderedOutput } from "../media/ffmpeg.js";
import { buildCropExpressions, computeCropWindow } from "../media/reframe.js";
import { buildAssSubtitles } from "../media/captions.js";
import { resolvePlaceholderMusicFile } from "../media/musicPlaceholder.js";
import type { CropKeyframe } from "@clipforge/shared";

/**
 * Renders (or re-renders) a single clip end to end from its current
 * EditConfig/CaptionSet/metadata, uploads the result + thumbnail to object
 * storage, validates the output, and flips the clip to READY/FAILED.
 * Used both by the initial pipeline and by regenerate/duplicate/re-render.
 */
export async function renderClipById(clipId: string, sourceVideoLocalPath: string): Promise<void> {
  const clip = await prisma.clip.findUniqueOrThrow({
    where: { id: clipId },
    include: { editConfig: true, captionSet: { include: { words: true } }, musicRecs: true, video: true },
  });

  await prisma.clip.update({ where: { id: clip.id }, data: { status: "RENDERING" } });

  const workDir = path.join(env.TMP_DIR, "render", randomUUID());
  await mkdir(workDir, { recursive: true });

  try {
    const editConfig = clip.editConfig;
    if (!editConfig) throw new Error("Clip is missing an edit configuration.");

    const sourceProbe = await probeFile(sourceVideoLocalPath);
    const { cropW, cropH } = computeCropWindow(sourceProbe.width, sourceProbe.height, editConfig.aspectRatio);
    const keyframes = (editConfig.cropKeyframes as unknown as CropKeyframe[]) ?? [];
    const { xExpr, yExpr } = buildCropExpressions(
      keyframes,
      editConfig.trimStartMs,
      sourceProbe.width,
      sourceProbe.height,
      cropW,
      cropH,
    );
    const cropFilter = `crop=${cropW}:${cropH}:${xExpr}:${yExpr}`;

    const outputWidth = editConfig.aspectRatio === "9:16" ? 1080 : editConfig.aspectRatio === "1:1" ? 1080 : 1920;
    const outputHeight = editConfig.aspectRatio === "9:16" ? 1920 : editConfig.aspectRatio === "1:1" ? 1080 : 1080;

    let subtitlesPath: string | undefined;
    if (clip.captionSet && clip.captionSet.words.length > 0) {
      const assContent = buildAssSubtitles(
        clip.captionSet.words.map((w) => ({
          text: w.text,
          startMs: w.startMs - editConfig.trimStartMs,
          endMs: w.endMs - editConfig.trimStartMs,
        })),
        {
          font: clip.captionSet.font,
          color: clip.captionSet.color,
          highlightMode: clip.captionSet.highlightMode as "word" | "phrase",
        },
        outputWidth,
        outputHeight,
      );
      subtitlesPath = path.join(workDir, "captions.ass");
      await writeFile(subtitlesPath, assContent, "utf8");
    }

    let musicPath: string | undefined;
    if (editConfig.musicTrackId) {
      const track = clip.musicRecs.find((m) => m.trackId === editConfig.musicTrackId);
      const durationSec = (editConfig.trimEndMs - editConfig.trimStartMs) / 1000;
      musicPath = await resolvePlaceholderMusicFile(track?.mood ?? "informative", durationSec);
    }

    const outputPath = path.join(workDir, "clip.mp4");
    await renderClip({
      sourceVideoPath: sourceVideoLocalPath,
      outputPath,
      startMs: editConfig.trimStartMs,
      endMs: editConfig.trimEndMs,
      cropFilter,
      outputWidth,
      outputHeight,
      fps: Math.min(Math.round(sourceProbe.fps) || 30, 30),
      bitrateKbps: 8000,
      subtitlesPath,
      musicPath,
      musicVolumePercent: editConfig.musicVolumePercent,
      originalAudioVolumePercent: editConfig.originalAudioVolumePercent,
      mutedRangesMs: (editConfig.mutedRangesMs as unknown as [number, number][]) ?? [],
    });

    const validation = await validateRenderedOutput(outputPath);
    if (!validation.valid) {
      throw new Error(`Rendered clip failed quality validation: ${validation.reason}`);
    }

    const thumbnailPath = path.join(workDir, "thumb.jpg");
    await generateThumbnail(outputPath, Math.min(1500, (editConfig.trimEndMs - editConfig.trimStartMs) / 4), thumbnailPath);

    const clipKey = `${clip.userId}/${clip.videoId}/clips/${clip.id}.mp4`;
    const thumbKey = `${clip.userId}/${clip.videoId}/thumbnails/${clip.id}.jpg`;
    const { readFile } = await import("node:fs/promises");
    await storage.putObject({ bucket: BUCKETS.clips, key: clipKey }, await readFile(outputPath), "video/mp4");
    await storage.putObject({ bucket: BUCKETS.thumbnails, key: thumbKey }, await readFile(thumbnailPath), "image/jpeg");

    await prisma.clip.update({
      where: { id: clip.id },
      data: {
        status: "READY",
        storageBucket: BUCKETS.clips,
        storageKey: clipKey,
        thumbnailStorageKey: thumbKey,
      },
    });
  } catch (err) {
    await prisma.clip.update({ where: { id: clip.id }, data: { status: "FAILED" } });
    throw err;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
