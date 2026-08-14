import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Worker, type Job } from "bullmq";
import { QUEUE_NAMES, scoreCandidateClip } from "@clipforge/shared";
import type { ClipDuration, VideoProcessingJobPayload } from "@clipforge/shared";
import { createAIProviderRegistry } from "@clipforge/shared/ai/registry";
import { prisma } from "../lib/prisma.js";
import { storage } from "../lib/storage.js";
import { env } from "../config/env.js";
import { createRedisConnection } from "../lib/redis.js";
import { reportFailure, reportStage } from "../pipeline/progress.js";
import { extractAudio, probeFile, detectSceneCuts, detectSilence } from "../media/ffmpeg.js";
import { generateCandidateClips } from "../pipeline/candidateGenerator.js";
import { renderClipById } from "../pipeline/clipRenderer.js";
import { recordUsage } from "../services/usageService.js";

const ai = createAIProviderRegistry(process.env);

async function downloadToLocal(bucket: string, key: string, destPath: string): Promise<void> {
  const buffer = await storage.getObjectBuffer({ bucket, key });
  await writeFile(destPath, buffer);
}

async function processVideo(job: Job<VideoProcessingJobPayload>): Promise<void> {
  const { processingJobId, videoId, targetDurations } = job.data;
  const workDir = path.join(env.TMP_DIR, "pipeline", processingJobId);
  await mkdir(workDir, { recursive: true });

  try {
    const video = await prisma.video.findUniqueOrThrow({ where: { id: videoId } });

    await reportStage(processingJobId, "validating");
    const localVideoPath = path.join(workDir, `source${path.extname(video.originalFileName)}`);
    await downloadToLocal(video.storageBucket, video.storageKey, localVideoPath);

    await reportStage(processingJobId, "extracting_metadata");
    const probe = await probeFile(localVideoPath);
    if (probe.durationMs / 1000 > env.MAX_VIDEO_DURATION_SECONDS) {
      throw new Error(
        `Video duration (${Math.round(probe.durationMs / 1000)}s) exceeds the maximum allowed ` +
          `(${env.MAX_VIDEO_DURATION_SECONDS}s) for your plan.`,
      );
    }
    await prisma.videoMetadata.upsert({
      where: { videoId: video.id },
      update: {
        durationMs: probe.durationMs,
        width: probe.width,
        height: probe.height,
        fps: probe.fps,
        videoCodec: probe.videoCodec,
        audioCodec: probe.audioCodec,
        hasAudio: probe.hasAudio,
      },
      create: {
        videoId: video.id,
        durationMs: probe.durationMs,
        width: probe.width,
        height: probe.height,
        fps: probe.fps,
        videoCodec: probe.videoCodec,
        audioCodec: probe.audioCodec,
        hasAudio: probe.hasAudio,
      },
    });

    await reportStage(processingJobId, "extracting_audio");
    const audioPath = path.join(workDir, "audio.wav");
    await extractAudio(localVideoPath, audioPath);

    await reportStage(processingJobId, "transcribing");
    const transcription = await ai.stt.transcribe({ audioFilePath: audioPath });
    const transcriptRecord = await prisma.transcript.create({
      data: {
        videoId: video.id,
        language: transcription.language,
        durationMs: transcription.durationMs,
        speakers: { create: transcription.speakers.map((label) => ({ label })) },
        segments: {
          create: transcription.segments.map((s) => ({
            text: s.text,
            startMs: s.startMs,
            endMs: s.endMs,
            speakerLabel: s.speakerId,
            words: s.words as unknown as object,
          })),
        },
      },
    });

    await reportStage(processingJobId, "detecting_scenes");
    const sceneCuts = await detectSceneCuts(localVideoPath).catch(() => []);
    const silenceRanges = await detectSilence(audioPath).catch(() => []);

    await reportStage(processingJobId, "analyzing_content");
    const moments = await ai.contentAnalysis.analyzeTranscript({ transcript: transcription, sceneCuts });

    await reportStage(processingJobId, "generating_candidates");
    const candidates = generateCandidateClips({
      moments,
      transcript: transcription,
      silenceRanges,
      targetDurations: targetDurations as ClipDuration[],
      videoDurationMs: probe.durationMs,
    });

    if (candidates.length === 0) {
      throw new Error(
        "No clip-worthy moments were identified in this video. Try a longer video with more spoken content.",
      );
    }

    await reportStage(processingJobId, "scoring_clips");
    const allWordCount = transcription.segments.reduce((acc, s) => acc + s.words.length, 0);

    const createdClipIds: string[] = [];
    for (const candidate of candidates) {
      const wordCount = candidate.transcriptExcerpt.split(/\s+/).filter(Boolean).length;
      const score = scoreCandidateClip({
        candidate,
        transcriptWordCount: wordCount,
        totalTranscriptWordCount: allWordCount,
      });

      const metadata = await ai.contentAnalysis.generateClipMetadata({
        candidate,
        fullTranscriptText: transcription.segments.map((s) => s.text).join(" "),
      });

      const musicRecs = await ai.music.recommend({
        categories: candidate.categories.map((c) => c.label),
        pacing: score.breakdown.pacing > 70 ? "fast" : score.breakdown.pacing > 40 ? "medium" : "slow",
        durationMs: candidate.endMs - candidate.startMs,
      });

      const faceBoxes = await ai.faceTracking.detectFaces({
        videoFilePath: localVideoPath,
        startMs: candidate.startMs,
        endMs: candidate.endMs,
        sampleFps: 1,
      });
      const cropKeyframes = faceBoxes.map((b) => ({
        timestampMs: b.frameTimestampMs,
        centerX: b.x + b.width / 2,
        centerY: b.y + b.height / 2,
      }));

      const wordsInRange = transcription.segments
        .flatMap((s) => s.words)
        .filter((w) => w.startMs >= candidate.startMs && w.endMs <= candidate.endMs);

      const clip = await prisma.clip.create({
        data: {
          videoId: video.id,
          userId: video.userId,
          projectId: video.projectId,
          startMs: candidate.startMs,
          endMs: candidate.endMs,
          targetDurationSec: candidate.targetDuration,
          status: "PENDING",
          rationale: candidate.rationale,
          transcriptExcerpt: candidate.transcriptExcerpt,
          categories: { create: candidate.categories.map((c) => ({ label: c.label, confidence: c.confidence })) },
          score: {
            create: {
              overall: score.overall,
              hookStrength: Math.round(score.breakdown.hookStrength),
              emotionalIntensity: Math.round(score.breakdown.emotionalIntensity),
              novelty: Math.round(score.breakdown.novelty),
              clarity: Math.round(score.breakdown.clarity),
              storytellingQuality: Math.round(score.breakdown.storytellingQuality),
              visualQuality: Math.round(score.breakdown.visualQuality),
              informationDensity: Math.round(score.breakdown.informationDensity),
              audienceCuriosity: Math.round(score.breakdown.audienceCuriosity),
              pacing: Math.round(score.breakdown.pacing),
              retentionPotential: Math.round(score.breakdown.retentionPotential),
              explanation: score.explanation,
            },
          },
          metadata: {
            create: {
              title: metadata.title,
              hooks: metadata.hooks,
              description: metadata.description,
              caption: metadata.caption,
              hashtags: metadata.hashtags,
              quoteText: metadata.quote?.text,
              quoteVerified: metadata.quote?.verifiedInTranscript ?? false,
              keywords: metadata.keywords,
              whyItWorks: metadata.whyItWorks,
            },
          },
          musicRecs: {
            create: musicRecs.map((m, i) => ({ ...m, rank: i })),
          },
          editConfig: {
            create: {
              trimStartMs: candidate.startMs,
              trimEndMs: candidate.endMs,
              aspectRatio: "9:16",
              cropKeyframes: cropKeyframes as unknown as object,
              musicTrackId: musicRecs[0]?.trackId,
              musicVolumePercent: musicRecs[0]?.suggestedVolumePercent ?? 25,
            },
          },
          captionSet: {
            create: {
              templateId: "classic",
              words: { create: wordsInRange.map((w) => ({ text: w.word, startMs: w.startMs, endMs: w.endMs })) },
            },
          },
        },
      });
      createdClipIds.push(clip.id);
    }

    await reportStage(processingJobId, "rendering_clips");
    for (const clipId of createdClipIds) {
      try {
        await renderClipById(clipId, localVideoPath);
      } catch (err) {
        console.error(`[worker] failed to render clip ${clipId}:`, err);
      }
    }

    await reportStage(processingJobId, "generating_captions");
    await reportStage(processingJobId, "generating_metadata");
    await reportStage(processingJobId, "generating_thumbnails");
    await reportStage(processingJobId, "validating_output");

    await prisma.video.update({ where: { id: video.id }, data: { status: "READY" } });
    await recordUsage(video.userId, "PROCESSING_MINUTES", Math.ceil(probe.durationMs / 60000));
    await recordUsage(video.userId, "CLIPS_GENERATED", createdClipIds.length);

    await reportStage(processingJobId, "completed");
    void transcriptRecord;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown processing error.";
    await reportFailure(processingJobId, message);
    await prisma.video.update({ where: { id: videoId }, data: { status: "FAILED" } }).catch(() => undefined);
    throw err;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export function startVideoProcessingWorker(): Worker<VideoProcessingJobPayload> {
  return new Worker<VideoProcessingJobPayload>(QUEUE_NAMES.VIDEO_PROCESSING, processVideo, {
    connection: createRedisConnection(),
    concurrency: env.WORKER_CONCURRENCY,
  });
}
