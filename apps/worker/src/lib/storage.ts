import { createStorageProviderFromEnv } from "@clipforge/shared/storage/s3Storage";
import { env } from "../config/env.js";

export const storage = createStorageProviderFromEnv(process.env);

export const BUCKETS = {
  originals: env.S3_BUCKET_ORIGINALS,
  clips: env.S3_BUCKET_CLIPS,
  thumbnails: env.S3_BUCKET_THUMBNAILS,
  exports: env.S3_BUCKET_EXPORTS,
} as const;
