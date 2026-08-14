# Architecture Document — AI Viral Clip Generator

## 1. Product Summary

AI Viral Clip Generator ("ClipForge" internally) ingests long-form video, transcribes and
analyses it, discovers candidate short-form moments, scores them with an explainable
"AI Content Potential Score," and renders publish-ready vertical (or configurable aspect
ratio) clips with captions, titles, hooks, quotes, hashtags, and music suggestions. Users
refine clips in a lightweight in-browser editor and export or publish to connected
social accounts.

This document describes the technical architecture. See `docs/PRD.md` for product
requirements and user journeys, and `docs/ROADMAP.md` for phased delivery.

## 2. Competitive Landscape & Differentiation

Researched category leaders: **OpusClip**, **Vizard**, **Klap**, **Captions**, **Descript**,
and adjacent tools (Munch, Repurpose.io). Common strengths observed across the category:

- Automatic transcription-driven clip discovery
- Vertical reframing via face/speaker tracking
- Auto-captions with stylised templates
- A single "virality"-style score
- One-click export presets per platform

Commonly reported gaps (from public reviews, changelogs, and user complaints) that this
product targets directly:

| Gap in existing tools | Our approach |
|---|---|
| Score is a black box ("Virality Score: 87") with no explanation | **Explainable scoring**: every clip shows the factor breakdown (hook strength, emotional intensity, novelty, clarity, pacing, etc.) and a plain-language rationale. We explicitly avoid claiming predictive/virality guarantees — the UI always labels it "AI Content Potential Score." |
| Fixed category taxonomy or no categorisation at all | **Dynamic, multi-label categorisation** — the AI proposes categories per clip from an open, extensible taxonomy rather than forcing every video into a fixed set. |
| Quotes/hooks sometimes fabricated or misattributed | **Grounded generation** — quote/hook generation is constrained to transcript spans with source offsets; the pipeline validates generated quotes against the transcript before display and flags anything that can't be matched. |
| Music recommendation is an afterthought or legally murky | **Mood/tempo-driven recommendation engine** with a pluggable licensed-music provider interface (royalty-free catalog, user uploads, or licensed API) — never silently embeds copyrighted audio. |
| Editors are either too shallow (no real control) or too complex (full NLE) | **Focused editor**: trim, reframe/crop, caption style, text/emoji/logo overlays, music swap/volume, mute ranges — the 20% of NLE features that cover 90% of short-form editing needs. |
| Publishing pretends to support platforms it doesn't | **Honest capability matrix** — platforms with real publishing APIs (YouTube Shorts, Facebook/Instagram via Meta Graph API where permissions allow) get direct publish/schedule; TikTok's public API and Instagram's stricter surfaces are clearly marked "Export & manual upload" unless/until the app has the necessary platform approval. |
| No feedback loop | **Usage/performance feedback loop** architecture (schema + jobs) that ingests platform analytics (where available) to bias future candidate ranking per-user, without claiming guaranteed outcomes. |

We do not copy OpusClip/Vizard/Klap/Captions/Descript branding, UI layouts, or
proprietary algorithms — only the general, publicly-understood *capabilities* of the
category are used as a feature checklist.

## 3. High-Level Architecture

```
                              ┌─────────────────────┐
                              │   Web App (React)   │
                              │  apps/web (Vite/TS)  │
                              └──────────┬───────────┘
                                         │ HTTPS/REST + WS (progress)
                              ┌──────────▼───────────┐
                              │   API Server (Node)   │
                              │  apps/api (Express/TS) │
                              │  authn/authz, REST,    │
                              │  signed URLs, webhooks │
                              └───┬───────────┬────────┘
                    ┌─────────────┘           └─────────────┐
          ┌─────────▼─────────┐                   ┌─────────▼─────────┐
          │   PostgreSQL       │                   │   Redis            │
          │  (Prisma ORM)      │                   │ (BullMQ queues +   │
          │  relational schema │                   │  cache + rate-limit)│
          └────────────────────┘                   └─────────┬─────────┘
                                                              │
                                                   ┌──────────▼──────────┐
                                                   │  Worker Pool (Node)  │
                                                   │  apps/worker         │
                                                   │  BullMQ consumers    │
                                                   │  FFmpeg pipeline     │
                                                   └───┬───────────┬─────┘
                                     ┌──────────────────┘           └───────────────┐
                          ┌──────────▼──────────┐                       ┌───────────▼───────────┐
                          │  Object Storage      │                       │  AI Provider Layer     │
                          │  S3 / MinIO (dev)     │                       │  (packages/shared/ai)  │
                          │  originals, clips,    │                       │  STT, LLM, TTS, music   │
                          │  thumbnails, exports   │                       │  mock + real adapters   │
                          └───────────────────────┘                       └────────────────────────┘
```

Services are independently deployable containers: `web`, `api`, `worker` (horizontally
scalable, N replicas), `postgres`, `redis`, `object-storage`. A `packages/shared` library
holds types, the AI provider abstraction, storage abstraction, and validation schemas
consumed by both `api` and `worker`.

## 4. Technology Choices

| Concern | Choice | Rationale |
|---|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind + TanStack Query + React Router | Fast dev loop, strong typing, no server-rendering complexity needed for an authenticated SaaS app behind login. |
| API server | Node.js 20 + TypeScript + Express | Ubiquitous, simple mental model for REST + streaming progress, shares types with worker via `packages/shared`. |
| Worker | Node.js 20 + TypeScript + BullMQ + fluent-ffmpeg | Same language/runtime as API (shared types/AI layer); BullMQ gives retries, concurrency control, delayed jobs, and dashboards (Bull Board). |
| Database | PostgreSQL 16 via Prisma ORM | Relational integrity for a complex domain (users→projects→videos→jobs→clips→scores→exports→publishing); Prisma migrations + type-safe client. |
| Cache / Queue | Redis 7 (BullMQ, rate limiting, session/token blacklist cache) | Single infra dependency serving multiple purposes. |
| Media processing | FFmpeg (via fluent-ffmpeg + ffprobe) | Industry standard, scriptable, supports crop/scale/drawtext/ASS subtitles/loudness normalisation. |
| Object storage | S3-compatible (AWS S3 in prod, MinIO in dev/test) | Signed URL support, resumable multipart uploads, cheap at scale. |
| Auth | JWT access + rotating refresh tokens, bcrypt, express-rate-limit, helmet, CSRF double-submit for cookie-based refresh | Stateless access tokens for API scalability; refresh tokens stored hashed in DB for revocation. |
| AI providers | Provider-abstraction interfaces with mock + OpenAI/Anthropic/Deepgram/ElevenLabs adapters | Avoids lock-in; app runs fully offline/local with deterministic mocks. |
| Containerisation | Docker + docker-compose (dev), same images for staging/prod | One build artifact promoted across environments. |
| CI | GitHub Actions | Lint, typecheck, unit/integration tests, build, (optional) image publish. |

TypeScript is used across `api`, `worker`, `web`, and `packages/shared`.

## 5. Database Design

Full schema lives in `apps/api/prisma/schema.prisma`; entity overview in
`docs/DATABASE.md`. Core entity groups:

- **Identity & access**: `User`, `RefreshToken`, `PasswordResetToken`, `Role`,
  `AuditLog`.
- **Content**: `Project`, `Video`, `VideoMetadata`, `Transcript`, `TranscriptSegment`,
  `Speaker`.
- **Processing**: `ProcessingJob`, `ProcessingJobEvent` (progress stream persisted for
  reconnects).
- **Clips**: `Clip`, `ClipCategory` (many-to-many via `ClipCategoryAssignment`),
  `ClipScore` (factor breakdown), `Caption`/`CaptionWord`, `ClipMetadata` (titles, hooks,
  hashtags, quotes, keywords), `MusicRecommendation`, `EditConfig`.
- **Delivery**: `Export`, `SocialAccount`, `PublishingJob`.
- **Commerce**: `SubscriptionPlan`, `Subscription`, `UsageRecord`, `UsageLimit`.
- **Ops**: `AuditLog` (shared), `AdminAction`.

All money/usage fields use integers (cents / seconds / bytes) to avoid float rounding.
Foreign keys use `ON DELETE CASCADE` for strictly-owned children (e.g. `TranscriptSegment`
→ `Transcript`) and `ON DELETE RESTRICT`/`SET NULL` where history must survive (e.g.
`AuditLog.userId`).

## 6. AI Pipeline

1. **Ingest & validate** — format/container/codec check, size/duration limits, malware
   scan hook (`packages/shared/security/scanFile`, pluggable ClamAV adapter).
2. **Media metadata** — `ffprobe` for duration, resolution, fps, codecs, audio channels.
3. **Audio extraction** — `ffmpeg` extracts mono 16kHz WAV for STT.
4. **Transcription** — `SpeechToTextProvider.transcribe()` → word-level timestamps,
   optional diarization (`speakerId` per word where the provider supports it).
5. **Scene detection** — `ffmpeg` scene-change filter produces cut timestamps used as
   candidate boundary hints for the segmenter and for reframe stability windows.
6. **Semantic analysis** — `ContentAnalysisProvider.analyzeTranscript()` (LLM) segments
   the transcript into semantic beats, tags moments (hook/humour/emotional/informative/
   surprising/etc.), and proposes clip-worthy spans with a rationale string per span,
   grounded to transcript offsets.
7. **Candidate generation** — deterministic segmenter merges LLM-proposed spans with
   scene-cut/silence boundaries, applies configurable target durations (15/30/45/60/90/
   180s), and guarantees each candidate has hook + body + resolution structure where the
   transcript allows it.
8. **Scoring** — `ScoringEngine` computes the multi-factor **AI Content Potential Score**
   (0–100) from hook strength, emotional intensity, novelty, clarity, information
   density, pacing/silence ratio, and transcript structure — each factor stored
   individually (`ClipScore`) for UI transparency.
9. **Category detection** — LLM assigns 1..N labels from the open taxonomy
   (`docs/AI_PIPELINE.md#taxonomy`) with per-label confidence; only labels above a
   confidence threshold are persisted.
10. **Metadata generation** — title, 3 alternative hooks, description, caption, hashtags,
    on-screen quote (verified against transcript span), keywords, "why this clip" 
    rationale.
11. **Music recommendation** — `MusicProvider.recommend()` maps category + mood/pacing to
    a ranked list of licensed/royalty-free tracks with tempo/intensity/suggested volume.
12. **Clip rendering** — FFmpeg trims, removes configured silence/filler ranges, applies
    reframe (face-tracked crop or manual), renders captions (burned-in ASS subtitles or
    exported as WebVTT for client-side rendering), overlays text/logo, mixes music bed.
13. **Thumbnail generation** — extracts a high-salience frame (highest motion + face
    presence heuristic, or first frame of the hook).
14. **Quality validation** — ffprobe re-check of output (duration, resolution, no
    zero-byte/corrupt file, audio stream present) before marking the clip `ready`.
15. **Availability** — clip flips to `ready`; frontend polls/subscribes to job progress
    and clip list.

Every AI call goes through the provider abstraction in `packages/shared/src/ai/*`, so
step 4, 6, 9, 10, 11 can be swapped between mock and real providers via environment
variables with zero application-code changes.

## 7. Video Reframing Strategy

Horizontal → vertical reframing uses a layered approach implemented in
`apps/worker/src/media/reframe.ts`:

1. If a `FaceTrackingProvider` is configured (mock heuristic by default; pluggable to a
   real CV model), sample frames, detect face bounding boxes, and compute a smoothed
   crop-center path (moving average to avoid jitter).
2. If no faces are detected, fall back to a saliency heuristic (motion-weighted center of
   frame) or a static center crop.
3. Manual override: users can drag a crop window per-segment in the editor; that
   overrides the automatic path for the edited range only.
4. FFmpeg `crop`+`scale` filtergraph executes the final path, keyframed per second for
   smooth virtual "pan."

## 8. Security Model

See `docs/SECURITY.md` for full detail. Summary:

- Password hashing: bcrypt (cost 12), never logged, never returned in any response.
- Access tokens: short-lived JWT (15 min), signed with `JWT_ACCESS_SECRET`.
- Refresh tokens: opaque random 256-bit token, stored **hashed** (SHA-256) in DB,
  rotated on every use, revocable, httpOnly+secure+SameSite cookie.
- CSRF: double-submit cookie token required on state-changing requests when using the
  cookie-based refresh flow.
- Rate limiting: `express-rate-limit` + Redis store on auth endpoints (login, register,
  password reset) and upload endpoints.
- Input validation: `zod` schemas on every route; no raw `req.body` passthrough to
  Prisma.
- File upload safety: MIME/type allow-list, extension/container cross-check via
  `ffprobe`, size ceiling, malware-scan hook, storage in a private bucket only,
  short-lived signed URLs for read/write.
- Secrets: never sent to the browser; loaded from environment/secret manager; `.env`
  files are gitignored, `.env.example` documents required keys.
- SQL injection: mitigated structurally via Prisma parameterised queries.
- XSS: React's default escaping + `DOMPurify` for any user-authored rich text (captions/
  overlays) rendered back as HTML.
- RBAC: `USER`, `ADMIN`, `SUPPORT` roles enforced by middleware; admin routes mounted
  under `/api/admin` and gated by `requireRole('ADMIN')`.
- Audit logging: authentication events, publishing actions, admin actions, subscription
  changes all write an `AuditLog` row.

## 9. Deployment Architecture

- **Dev**: `docker-compose.yml` brings up postgres, redis, minio, api, worker, web with
  hot reload volumes.
- **Test/CI**: ephemeral postgres/redis service containers in GitHub Actions; `.env.test`.
- **Staging/Prod**: same container images, environment-specific `.env`/secret manager
  values; `docker-compose.prod.yml` as a minimal reference (real deployments would target
  ECS/Fargate, Kubernetes, or a PaaS — the compose file documents the equivalent service
  topology). Object storage points at real S3; Redis/Postgres point at managed services
  (RDS/ElastiCache or equivalents).
- Horizontal scaling: `api` and `worker` are stateless and can run N replicas; BullMQ
  concurrency is configured per worker process (`WORKER_CONCURRENCY`) and queues are
  partitioned (`video-processing`, `clip-rendering`, `publishing`) so rendering load
  doesn't starve lightweight jobs.
- Health checks: `/healthz` (liveness) and `/readyz` (DB+Redis check) on `api`; worker
  exposes a metrics/health port for orchestrator probes.

## 10. Scaling Strategy

- CPU-bound FFmpeg rendering is the primary bottleneck → worker pool scales
  horizontally; queue concurrency tuned per instance size; GPU-accelerated encoding
  (`h264_nvenc`/`videotoolbox`) can be toggled via `FFMPEG_HWACCEL` where available.
  workers pull from prioritised queues so short jobs (thumbnailing, metadata) aren't
  blocked behind long renders.
- Read-heavy API traffic (clip library, dashboard) uses Redis caching for expensive
  aggregate queries (usage totals, admin analytics) with short TTLs.
- Object storage and CDN (CloudFront/equivalent) in front of exported clips reduces
  repeated egress cost for previews.
- Database: composite indexes on `(userId, createdAt)`/`(videoId, status)` style access
  patterns (see `docs/DATABASE.md`); read replicas are a documented future step once
  analytics read load grows.

## 11. Cost Considerations

- AI provider costs dominate variable cost (STT minutes, LLM tokens) — usage metering
  (`UsageRecord`) ties every AI call and processing minute to a user/plan so limits can
  be enforced before cost is incurred.
- FFmpeg rendering cost is proportional to output resolution/duration/bitrate — export
  presets cap max resolution/bitrate per plan tier (configurable in admin, not hard-coded).
  Storage lifecycle rules purge temporary processing artifacts (raw audio, intermediate
  renders) after a configurable retention window (default 24h) to control storage cost.
- Mock providers allow full local development and CI without incurring any external API
  cost.

## 12. External Integrations

| Integration | Purpose | Status in this repo |
|---|---|---|
| OpenAI / Anthropic / Google Gemini | LLM content analysis, metadata generation | Adapter interfaces + mock; real adapters implemented behind env-gated API keys |
| Deepgram / Whisper-compatible STT | Transcription + diarization | Adapter interface + mock; real adapter stub reading `STT_PROVIDER` |
| ElevenLabs-style TTS | Optional voiceover/dub features (future) | Interface defined, mock implementation |
| Royalty-free / licensed music API | Music recommendation catalog | Interface + local royalty-free JSON catalog fixture; pluggable to a real licensed API |
| AWS S3 / MinIO | Object storage | Fully implemented via `@aws-sdk/client-s3` (MinIO-compatible) |
| Meta Graph API (Instagram/Facebook) | OAuth connect + publish where permitted | OAuth flow + adapter interface; direct publish implemented against Graph API endpoints, gated behind app review in production |
| YouTube Data API | OAuth connect + Shorts upload | OAuth flow + adapter interface; direct publish implemented |
| TikTok | Account connect | OAuth flow scaffolded; direct publish marked unavailable without platform approval — export/download workflow offered instead |

Every adapter without production credentials configured automatically falls back to a
mock implementation so the full workflow (including "publishing") is exercisable in
local development without any external account.
