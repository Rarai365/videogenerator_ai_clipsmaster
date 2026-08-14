import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

// Load the monorepo-root .env regardless of which directory this process was
// started from, so `pnpm --filter @clipforge/api dev` and Docker both see
// the same single .env file (see docker-compose.yml / .env.example).
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

  CSRF_SECRET: z.string().min(16),
  COOKIE_DOMAIN: z.string().optional(),

  WEB_APP_URL: z.string().url().default("http://localhost:5173"),
  API_PUBLIC_URL: z.string().url().default("http://localhost:4000"),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),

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
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  DEEPGRAM_API_KEY: z.string().optional(),

  TOKEN_ENCRYPTION_KEY: z.string().min(32).default("dev-only-token-encryption-key-32b"),

  MAX_UPLOAD_BYTES: z.coerce.number().default(5 * 1024 * 1024 * 1024),
  MAX_VIDEO_DURATION_SECONDS: z.coerce.number().default(4 * 60 * 60),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:");
    console.error(parsed.error.flatten().fieldErrors);
    throw new Error("Environment validation failed. See docs/ENVIRONMENT_VARIABLES.md.");
  }
  return parsed.data;
}

export const env = loadEnv();
