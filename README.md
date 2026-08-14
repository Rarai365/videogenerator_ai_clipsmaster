# ClipForge — AI Viral Clip Generator

ClipForge turns long-form video (podcasts, interviews, webinars, streams) into
publish-ready short-form clips for Instagram Reels, YouTube Shorts, Facebook
Reels, and TikTok. It transcribes the source video, finds clip-worthy
moments, explains *why* each one was selected with a transparent multi-factor
**AI Content Potential Score**, generates titles/hooks/captions/hashtags,
recommends mood-matched music, reframes to vertical video, and gives you a
focused editor before you export or publish.

See `docs/PRD.md` for the full product requirements and `docs/ARCHITECTURE.md`
for the technical design, including how ClipForge differentiates from
OpusClip/Vizard/Klap/Captions/Descript-style tools.

## Contents

- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Running with Docker Compose](#running-with-docker-compose)
- [Running without Docker](#running-without-docker)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Running the background workers](#running-the-background-workers)
- [FFmpeg / media processing](#ffmpeg--media-processing)
- [Configuring AI providers](#configuring-ai-providers)
- [Configuring storage](#configuring-storage)
- [Tests](#tests)
- [Building for production](#building-for-production)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Further documentation](#further-documentation)

## Project structure

```
ai-viral-clip-generator/
├── apps/
│   ├── api/        Express + TypeScript REST API (auth, videos, clips, exports, social, admin)
│   ├── worker/      BullMQ + FFmpeg background pipeline (transcription → clip rendering)
│   └── web/         React + Vite + TypeScript SPA
├── packages/
│   ├── shared/      AI provider abstraction, scoring engine, storage abstraction, validation schemas, domain types
│   └── database/    Prisma schema, migrations, seed data (shared by api + worker)
├── docs/            Architecture, PRD, and per-topic reference docs
├── docker-compose.yml         Local dev stack (Postgres, Redis, MinIO, api, worker, web)
├── docker-compose.prod.yml    Reference production service topology
└── .env.example
```

Every app is TypeScript. `packages/shared` is the single source of truth for
AI provider interfaces, the scoring engine, storage abstraction, and Zod
validation schemas, so `api` and `worker` never duplicate business logic.

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io/) 9+ (`corepack enable` will provide it)
- Docker + Docker Compose (recommended — provides Postgres, Redis, and MinIO)
- **FFmpeg** on the machine running the worker, if not using Docker (the
  worker container installs it automatically)

## Quick start

The fastest path to a fully working local instance uses Docker Compose for
infrastructure and Docker for the app containers themselves:

```bash
git clone <this-repo>
cd ai-viral-clip-generator
cp .env.example .env        # edit secrets if you want; safe defaults are provided
docker compose up --build
```

Then, in a separate terminal, run migrations and seed data:

```bash
pnpm install
pnpm prisma:migrate
pnpm prisma:seed
```

Open http://localhost:8080 (web, proxied to the API) and log in with the seed
demo account:

```
demo@clipforge.local / Demo1234!
```

An admin account is also seeded: `admin@clipforge.local / Admin123!`.

All AI providers default to **mock mode**, so the entire pipeline —
transcription, moment detection, scoring, captioning, music recommendation,
even "publishing" — works end-to-end with zero external API keys. See
[Configuring AI providers](#configuring-ai-providers) to switch to real
providers.

## Running with Docker Compose

`docker-compose.yml` starts:

| Service | Purpose | Port |
|---|---|---|
| `postgres` | Primary database | 5432 |
| `redis` | BullMQ queues, cache, rate limiting | 6379 |
| `minio` / `minio-init` | S3-compatible object storage (dev) + bucket bootstrap | 9000 / 9001 (console) |
| `api` | REST API | 4000 |
| `worker` | Background processing pipeline | — |
| `web` | Static SPA served via nginx, proxies `/api` to `api` | 8080 |

```bash
docker compose up --build         # start everything
docker compose logs -f worker     # tail worker logs while a video processes
docker compose down                # stop (add -v to also wipe volumes)
```

## Running without Docker

Useful for fast iteration on `api`/`worker`/`web` with hot reload, while
still using Dockerized Postgres/Redis/MinIO for infra:

```bash
docker compose up postgres redis minio minio-init
pnpm install
pnpm prisma:generate
pnpm prisma:migrate
pnpm prisma:seed

# in separate terminals
pnpm dev:api
pnpm dev:worker
pnpm dev:web
```

The web dev server runs on http://localhost:5173 and proxies `/api` to
`http://localhost:4000` (see `apps/web/vite.config.ts`).

`apps/worker` requires FFmpeg on your `PATH` when run outside Docker:
`brew install ffmpeg` (macOS) or `apt install ffmpeg` (Debian/Ubuntu).

## Environment variables

All environment variables are documented in `.env.example` and in
[`docs/ENVIRONMENT_VARIABLES.md`](docs/ENVIRONMENT_VARIABLES.md). A single
root `.env` file is shared by `api`, `worker`, and Docker Compose. Copy it and
adjust as needed:

```bash
cp .env.example .env
```

At minimum, generate real secrets for production:

```bash
openssl rand -hex 32   # JWT_ACCESS_SECRET
openssl rand -hex 32   # CSRF_SECRET
openssl rand -hex 32   # TOKEN_ENCRYPTION_KEY
```

## Database setup

The schema lives in `packages/database/prisma/schema.prisma` and is shared by
`api` and `worker` via the `@clipforge/database` workspace package (see
[`docs/DATABASE.md`](docs/DATABASE.md) for the full entity reference).

```bash
pnpm prisma:generate   # generate the Prisma client
pnpm prisma:migrate    # create/apply a dev migration
pnpm prisma:seed       # seed subscription plans + demo/admin users
pnpm prisma:studio     # browse the database
```

## Running the background workers

`apps/worker` runs five BullMQ consumers (video processing, clip rendering,
export rendering, publishing, analytics sync) in a single process, with
concurrency controlled by `WORKER_CONCURRENCY`. See
[`docs/BACKGROUND_JOBS.md`](docs/BACKGROUND_JOBS.md) for the full pipeline
and queue design.

```bash
pnpm dev:worker     # local
docker compose up worker   # Docker
```

Scale horizontally by running multiple worker containers/replicas — BullMQ
handles distributing jobs across them.

## FFmpeg / media processing

The worker uses `fluent-ffmpeg` to shell out to the system `ffmpeg`/`ffprobe`
binaries for every media operation (metadata extraction, audio extraction,
scene/silence detection, cropping/reframing, caption burn-in, audio mixing,
thumbnailing, export transcoding). See
[`docs/VIDEO_PROCESSING.md`](docs/VIDEO_PROCESSING.md) for the full pipeline
and the FFmpeg filter graphs used. Set `FFMPEG_HWACCEL` (e.g. `h264_nvenc`)
to enable hardware-accelerated encoding where available.

## Configuring AI providers

Every AI capability (speech-to-text, content analysis, music recommendation,
face tracking) is defined as an interface in `packages/shared/src/ai/types.ts`
with a mock implementation used by default. Switch providers via env vars:

```bash
STT_PROVIDER=openai            # mock | openai | deepgram
CONTENT_ANALYSIS_PROVIDER=anthropic   # mock | openai | anthropic
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
DEEPGRAM_API_KEY=...
```

API keys are read server-side only (`apps/worker`/`apps/api` env) and are
**never** sent to the browser. See
[`docs/AI_PIPELINE.md`](docs/AI_PIPELINE.md) for the full pipeline, the
category taxonomy, and how to add a new provider.

## Configuring storage

Object storage uses the S3 API (`@aws-sdk/client-s3`), pointed at MinIO in
development and real S3 (or any S3-compatible service) in production:

```bash
S3_ENDPOINT=            # leave unset for real AWS S3; set for MinIO/other S3-compatible services
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_BUCKET_ORIGINALS=clipforge-originals
S3_BUCKET_CLIPS=clipforge-clips
S3_BUCKET_THUMBNAILS=clipforge-thumbnails
S3_BUCKET_EXPORTS=clipforge-exports
```

All buckets are private; the app only ever hands out short-lived signed URLs
(see `packages/shared/src/storage/s3Storage.ts`).

## Tests

```bash
pnpm test              # run all workspace test suites
pnpm --filter @clipforge/shared test
pnpm --filter @clipforge/worker test
pnpm --filter @clipforge/api test     # requires Postgres + Redis running
pnpm --filter @clipforge/web test
```

See [`docs/TESTING.md`](docs/TESTING.md) for what's covered and how CI runs
these (`.github/workflows/ci.yml`) against real Postgres/Redis service
containers.

## Building for production

```bash
pnpm build      # builds packages/shared, then all apps
```

Or build the production Docker images directly:

```bash
docker build -f apps/api/Dockerfile -t clipforge-api .
docker build -f apps/worker/Dockerfile -t clipforge-worker .
docker build -f apps/web/Dockerfile -t clipforge-web .
```

## Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for staging/production
guidance, and `docker-compose.prod.yml` for a reference multi-replica
topology. In short: run the same container images against managed Postgres,
Redis, and S3, put a reverse proxy/CDN in front of `web`, and scale
`api`/`worker` horizontally.

## Troubleshooting

Common issues (FFmpeg not found, upload signed-URL CORS errors, Prisma
migration drift, stuck jobs, provider API key errors) are covered in
[`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md).

## Further documentation

| Doc | Covers |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System design, tech choices, security model, deployment, scaling, cost |
| [`docs/PRD.md`](docs/PRD.md) | Product requirements and user journeys |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Phased implementation plan |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Entity reference, indexes, constraints |
| [`docs/API.md`](docs/API.md) | REST endpoint reference |
| [`docs/AI_PIPELINE.md`](docs/AI_PIPELINE.md) | AI processing pipeline, category taxonomy, provider abstraction |
| [`docs/VIDEO_PROCESSING.md`](docs/VIDEO_PROCESSING.md) | FFmpeg pipeline, reframing, captions, music mixing |
| [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md) | Auth flows, tokens, sessions |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Security controls and threat model |
| [`docs/SOCIAL_INTEGRATIONS.md`](docs/SOCIAL_INTEGRATIONS.md) | OAuth + publishing capability matrix |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Staging/production deployment |
| [`docs/ENVIRONMENT_VARIABLES.md`](docs/ENVIRONMENT_VARIABLES.md) | Full env var reference |
| [`docs/BACKGROUND_JOBS.md`](docs/BACKGROUND_JOBS.md) | Queues, workers, retry/backoff |
| [`docs/TESTING.md`](docs/TESTING.md) | Test suite structure and how to run it |
| [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) | Common errors and fixes |
| [`docs/FUTURE_IMPROVEMENTS.md`](docs/FUTURE_IMPROVEMENTS.md) | Known simplifications and next steps |

## License

Proprietary — internal project. Update this section before any external
distribution.
