# Environment Variables

A single root `.env` (copy from `.env.example`) is shared by `docker-compose`,
`apps/api`, and `apps/worker`. `apps/web` only reads `VITE_`-prefixed vars at
build time.

## Core

| Variable | Default | Used by | Notes |
|---|---|---|---|
| `NODE_ENV` | `development` | api, worker | `development` \| `test` \| `staging` \| `production` |
| `DATABASE_URL` | — | api, worker, database | Postgres connection string |
| `REDIS_URL` | — | api, worker | BullMQ queues, cache, rate limiting |

## API server

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | |
| `API_PUBLIC_URL` | `http://localhost:4000` | Used to build OAuth redirect URIs |
| `WEB_APP_URL` | `http://localhost:5173` | CORS allow-list origin |
| `JWT_ACCESS_SECRET` | — | **Required, min 32 chars.** `openssl rand -hex 32` |
| `JWT_ACCESS_TTL_SECONDS` | `900` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Refresh token lifetime |
| `CSRF_SECRET` | — | **Required, min 16 chars.** HMAC key for CSRF cookie signing |
| `TOKEN_ENCRYPTION_KEY` | — | **Required, min 32 chars.** Encrypts OAuth tokens at rest |
| `COOKIE_DOMAIN` | unset | Set for multi-subdomain production deployments |
| `MAX_UPLOAD_BYTES` | `5368709120` (5GB) | Enforced server-side, independent of any plan limit |
| `MAX_VIDEO_DURATION_SECONDS` | `14400` (4h) | Enforced after metadata extraction |

## Object storage

| Variable | Default | Notes |
|---|---|---|
| `S3_REGION` | `us-east-1` | |
| `S3_ENDPOINT` | unset | Set for MinIO/non-AWS S3-compatible storage; leave unset for real AWS S3 |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | `minioadmin` / `minioadmin` | Use IAM credentials in production |
| `S3_FORCE_PATH_STYLE` | `true` | Required by MinIO |
| `S3_BUCKET_ORIGINALS` / `_CLIPS` / `_THUMBNAILS` / `_EXPORTS` | `clipforge-*` | Must be created before use (docker-compose's `minio-init` does this for dev) |

## AI providers

| Variable | Default | Notes |
|---|---|---|
| `STT_PROVIDER` | `mock` | `mock` \| `openai` \| `deepgram` |
| `CONTENT_ANALYSIS_PROVIDER` | `mock` | `mock` \| `openai` \| `anthropic` |
| `OPENAI_API_KEY` | unset | Required if either provider above is `openai` |
| `OPENAI_CHAT_MODEL` | `gpt-4o-mini` | |
| `ANTHROPIC_API_KEY` | unset | Required if `CONTENT_ANALYSIS_PROVIDER=anthropic` |
| `ANTHROPIC_MODEL` | `claude-sonnet-5` | |
| `DEEPGRAM_API_KEY` | unset | Required if `STT_PROVIDER=deepgram` |

## Social OAuth (optional)

| Variable | Notes |
|---|---|
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Enables real YouTube OAuth connect |
| `META_APP_ID` / `META_APP_SECRET` | Enables real Facebook/Instagram OAuth connect |

Unset → `POST /api/social/:platform/connect` falls back to a mock connection
(see `docs/SOCIAL_INTEGRATIONS.md`).

## Worker

| Variable | Default | Notes |
|---|---|---|
| `WORKER_CONCURRENCY` | `2` | Per-process BullMQ concurrency, per queue |
| `FFMPEG_HWACCEL` | unset | e.g. `h264_nvenc` to enable hardware encoding |
| `TMP_DIR` | `/tmp/clipforge` | Scratch space for in-flight renders; cleaned up per-job |

## Frontend (Vite, build-time)

| Variable | Default | Notes |
|---|---|---|
| `VITE_API_PROXY_TARGET` | `http://localhost:4000` | Dev-server proxy target for `/api` |

## Validation

Both `apps/api/src/config/env.ts` and `apps/worker/src/config/env.ts` parse
`process.env` through a Zod schema at startup and **fail fast** with a clear
error if a required variable is missing or malformed — there is no silent
fallback to an insecure default for secrets in a way that could go unnoticed.
