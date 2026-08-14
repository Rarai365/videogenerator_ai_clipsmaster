import type { ProcessingStage } from "@clipforge/shared";
import { prisma } from "../lib/prisma.js";

const STAGE_MESSAGES: Record<ProcessingStage, string> = {
  queued: "Queued for processing.",
  validating: "Validating uploaded file.",
  extracting_metadata: "Reading video metadata (duration, resolution, codecs).",
  extracting_audio: "Extracting audio track for transcription.",
  transcribing: "Transcribing speech to text.",
  detecting_scenes: "Detecting scene changes for natural cut points.",
  analyzing_content: "Analyzing the transcript for interesting moments.",
  generating_candidates: "Identifying candidate clip boundaries.",
  scoring_clips: "Scoring candidate clips for content potential.",
  rendering_clips: "Rendering vertical clips with reframing.",
  generating_captions: "Generating and styling captions.",
  generating_metadata: "Writing titles, hooks, and hashtags.",
  generating_thumbnails: "Generating clip thumbnails.",
  validating_output: "Validating rendered output quality.",
  completed: "Processing complete.",
  failed: "Processing failed.",
};

const STAGE_ORDER: ProcessingStage[] = [
  "queued",
  "validating",
  "extracting_metadata",
  "extracting_audio",
  "transcribing",
  "detecting_scenes",
  "analyzing_content",
  "generating_candidates",
  "scoring_clips",
  "rendering_clips",
  "generating_captions",
  "generating_metadata",
  "generating_thumbnails",
  "validating_output",
  "completed",
];

export async function reportStage(jobId: string, stage: ProcessingStage): Promise<void> {
  const stageIndex = STAGE_ORDER.indexOf(stage);
  const progressPct = Math.round((Math.max(stageIndex, 0) / (STAGE_ORDER.length - 1)) * 100);

  await prisma.$transaction([
    prisma.processingJob.update({
      where: { id: jobId },
      data: {
        currentStage: stage,
        progressPct,
        status: stage === "completed" ? "COMPLETED" : "RUNNING",
        ...(stage === "completed" ? { completedAt: new Date() } : {}),
      },
    }),
    prisma.processingJobEvent.create({
      data: { jobId, stage, message: STAGE_MESSAGES[stage], progressPct },
    }),
  ]);
}

export async function reportFailure(jobId: string, errorMessage: string): Promise<void> {
  await prisma.$transaction([
    prisma.processingJob.update({
      where: { id: jobId },
      data: { status: "FAILED", currentStage: "failed", errorMessage },
    }),
    prisma.processingJobEvent.create({
      data: { jobId, stage: "failed", message: errorMessage, progressPct: 0 },
    }),
  ]);
}
