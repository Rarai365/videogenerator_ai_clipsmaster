import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

// Load the monorepo-root .env regardless of which directory this process was
// started from (see apps/api/src/config/env.ts for the same pattern).
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  S3_REGION: z.string().default("us-east-1"),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().default("minioadmin"),
  S3_SECRET_ACCESS_KEY: z.string().default("minioadmin"),
  S3_FORCE_PATH_STYLE: z.string().default("true"),
  S3_BUCKET_ORIGINALS: z.string().default("clipforge-originals"),
  S3_BUCKET_CLIPS: z.string().default("clipforge-clips"),
  S3_BUCKET_THUMBNAILS: z.string().default("clipforge-thumbnails"),
  S3_BUCKET_EXPORTS: z.string().default("clipforge-exports"),

  STT_PROVIDER: z.enum(["mock", "openai", "deepgram"]).default("mock"),
  CONTENT_ANALYSIS_PROVIDER: z.enum(["mock", "openai", "anthropic"]).default("mock"),

  TOKEN_ENCRYPTION_KEY: z.string().min(32).default("dev-only-token-encryption-key-32b"),

  WORKER_CONCURRENCY: z.coerce.number().default(2),
  FFMPEG_HWACCEL: z.string().optional(),
  TMP_DIR: z.string().default("/tmp/clipforge"),
  MAX_VIDEO_DURATION_SECONDS: z.coerce.number().default(4 * 60 * 60),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid worker environment configuration:", parsed.error.flatten().fieldErrors);
    throw new Error("Environment validation failed. See docs/ENVIRONMENT_VARIABLES.md.");
  }
  return parsed.data;
}

export const env = loadEnv();
