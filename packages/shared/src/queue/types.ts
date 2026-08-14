export const QUEUE_NAMES = {
  VIDEO_PROCESSING: "video-processing",
  CLIP_RENDERING: "clip-rendering",
  PUBLISHING: "publishing",
  ANALYTICS_SYNC: "analytics-sync",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export interface VideoProcessingJobPayload {
  processingJobId: string;
  videoId: string;
  targetDurations: number[];
}

export interface ClipRenderJobPayload {
  clipId: string;
}

export interface PublishingJobPayload {
  publishingJobId: string;
}

export interface AnalyticsSyncJobPayload {
  publishingJobId: string;
}
