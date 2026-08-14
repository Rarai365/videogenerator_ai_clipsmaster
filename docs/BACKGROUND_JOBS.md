# Background Jobs

ClipForge uses [BullMQ](https://docs.bullmq.io/) on Redis for all
asynchronous work, so uploads and re-renders never block an HTTP request.
Producers live in `apps/api/src/lib/queues.ts`; consumers live in
`apps/worker/src/workers/`.

## Queues

| Queue (`QUEUE_NAMES`) | Producer | Consumer | Purpose |
|---|---|---|---|
| `video-processing` | `POST /api/videos/:id/complete-upload` | `videoProcessingWorker.ts` | Full 15-stage pipeline: transcribe → analyze → candidate-generate → score → render every clip. |
| `clip-rendering` | `POST /api/clips/:id/re-render`, `POST /api/clips/:id/duplicate` | `clipRenderingWorker.ts` | Re-renders a single clip from its current `EditConfig`. |
| `clip-export` | `POST /api/exports` | `exportWorker.ts` | Transcodes a ready clip to a platform export preset. |
| `publishing` | `POST /api/social/publish` | `publishingWorker.ts` | Calls the platform publish adapter (or schedules via a delayed job). |
| `analytics-sync` | Recurring (`scheduleAnalyticsSweep`) | `analyticsSyncWorker.ts` | Pulls performance metrics for published clips every 15 minutes. |

Each queue is independent so a burst of exports doesn't starve new video
uploads, and vice versa — see `docs/ARCHITECTURE.md#10-scaling-strategy`.

## Retry & backoff

Jobs are enqueued with `attempts` + exponential `backoff` (e.g. video
processing: 3 attempts, 5s base backoff). A job that exhausts its attempts
is marked `FAILED` on its corresponding DB row (`ProcessingJob`, `Export`,
`PublishingJob`) with an `errorMessage`, and surfaces in the admin dashboard
(`GET /api/admin/jobs?status=FAILED`, `GET /api/admin/errors`) with a
one-click retry (`POST /api/admin/jobs/:id/retry`).

## Progress reporting

`apps/worker/src/pipeline/progress.ts` writes both a live `ProcessingJob`
row (`currentStage`, `progressPct`, `status`) and an append-only
`ProcessingJobEvent` history. The frontend polls `GET /api/videos/:id` every
3 seconds while a job is active (`apps/web/src/pages/ProcessingPage.tsx`)
and stops polling once the job reaches a terminal state — this is
"near-real-time" progress without requiring a WebSocket/SSE layer, and the
user is free to navigate away and come back since state lives in Postgres,
not in the browser.

## Scaling workers

`WORKER_CONCURRENCY` controls how many jobs a single worker process handles
concurrently per queue. Run more worker replicas/containers to scale
horizontally — BullMQ's Redis-backed queue naturally load-balances jobs
across all connected workers. See `docker-compose.prod.yml` for a
multi-replica reference.

## Local inspection

Since Redis is exposed on `localhost:6379` in `docker-compose.yml`, you can
inspect queues with any BullMQ-compatible dashboard (e.g. Bull Board) pointed
at the same Redis instance, or via `redis-cli` directly. The admin dashboard
also surfaces live queue depth (`GET /api/admin/usage/overview`).
