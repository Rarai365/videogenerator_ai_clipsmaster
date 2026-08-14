// Core domain types shared across api, worker, and web.

export const CLIP_DURATIONS = [15, 30, 45, 60, 90, 180] as const;
export type ClipDuration = (typeof CLIP_DURATIONS)[number];

export const ASPECT_RATIOS = ["9:16", "16:9", "1:1", "4:5"] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

// Open, extensible taxonomy. The AI is not restricted to only these labels -
// analyzeTranscript() may return novel category strings, but the UI treats this
// list as the "known" set for icons/colors and falls back to a generic badge
// for anything else.
export const KNOWN_CATEGORIES = [
  "funny",
  "amazing",
  "informative",
  "educational",
  "motivational",
  "inspirational",
  "emotional",
  "sad",
  "scenic",
  "surprising",
  "controversial",
  "storytelling",
  "life_advice",
  "reaction",
  "dramatic",
  "interesting",
] as const;
export type KnownCategory = (typeof KNOWN_CATEGORIES)[number];

export const PROCESSING_STAGES = [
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
  "failed",
] as const;
export type ProcessingStage = (typeof PROCESSING_STAGES)[number];

export const CLIP_STATUSES = [
  "pending",
  "rendering",
  "ready",
  "failed",
] as const;
export type ClipStatus = (typeof CLIP_STATUSES)[number];

export const SCORE_FACTORS = [
  "hookStrength",
  "emotionalIntensity",
  "novelty",
  "clarity",
  "storytellingQuality",
  "visualQuality",
  "informationDensity",
  "audienceCuriosity",
  "pacing",
  "retentionPotential",
] as const;
export type ScoreFactor = (typeof SCORE_FACTORS)[number];

export type ScoreBreakdown = Record<ScoreFactor, number>; // each 0-100

export interface TranscriptWord {
  word: string;
  startMs: number;
  endMs: number;
  speakerId?: string;
  confidence?: number;
}

export interface TranscriptSegmentInput {
  text: string;
  startMs: number;
  endMs: number;
  speakerId?: string;
  words: TranscriptWord[];
}

export interface TranscriptionResult {
  language: string;
  durationMs: number;
  segments: TranscriptSegmentInput[];
  speakers: string[];
}

export interface SceneCut {
  timestampMs: number;
  confidence: number;
}

export interface ContentMoment {
  startMs: number;
  endMs: number;
  categories: { label: string; confidence: number }[];
  rationale: string;
  transcriptExcerpt: string;
  hookText?: string;
}

export interface CandidateClip {
  startMs: number;
  endMs: number;
  targetDuration: ClipDuration;
  categories: { label: string; confidence: number }[];
  rationale: string;
  transcriptExcerpt: string;
  silenceRangesRemovedMs: [number, number][];
}

export interface GeneratedClipMetadata {
  title: string;
  hooks: string[]; // alternative hooks, first is recommended
  description: string;
  caption: string;
  hashtags: string[];
  quote: { text: string; verifiedInTranscript: boolean } | null;
  keywords: string[];
  whyItWorks: string;
}

export interface MusicRecommendation {
  trackId: string;
  title: string;
  artist: string;
  mood: string;
  tempoBpm: number;
  intensity: "low" | "medium" | "high";
  suggestedVolumePercent: number;
  previewUrl: string;
  licensingSource: "royalty_free" | "user_upload" | "licensed_api";
}

export interface FaceBox {
  frameTimestampMs: number;
  x: number; // normalized 0-1
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export interface CropKeyframe {
  timestampMs: number;
  centerX: number; // normalized 0-1
  centerY: number;
}
