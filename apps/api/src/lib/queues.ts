import { Queue } from "bullmq";
import { QUEUE_NAMES } from "@clipforge/shared";
import type {
  AnalyticsSyncJobPayload,
  ClipRenderJobPayload,
  PublishingJobPayload,
  VideoProcessingJobPayload,
} from "@clipforge/shared";
import { createQueueRedisConnection } from "./redis.js";

const connection = createQueueRedisConnection();

export const videoProcessingQueue = new Queue<VideoProcessingJobPayload>(
  QUEUE_NAMES.VIDEO_PROCESSING,
  { connection },
);
export const clipRenderingQueue = new Queue<ClipRenderJobPayload>(QUEUE_NAMES.CLIP_RENDERING, {
  connection,
});
export const publishingQueue = new Queue<PublishingJobPayload>(QUEUE_NAMES.PUBLISHING, { connection });
export const analyticsSyncQueue = new Queue<AnalyticsSyncJobPayload>(QUEUE_NAMES.ANALYTICS_SYNC, {
  connection,
});
