# Deployment

## Environments

| Environment | Database/Redis/Storage | How it's run |
|---|---|---|
| Development | Docker Compose (Postgres/Redis/MinIO) | `docker compose up` or `pnpm dev:*` |
| Test/CI | Ephemeral GitHub Actions service containers | `.github/workflows/ci.yml` |
| Staging/Production | Managed Postgres (e.g. RDS), managed Redis (e.g. ElastiCache), real S3 | Same container images as dev, promoted with environment-specific config |

The same three Docker images (`apps/api/Dockerfile`,
`apps/worker/Dockerfile`, `apps/web/Dockerfile`) are used unchanged across
staging and production — only environment variables and secrets differ. This
is the "one build artifact, promoted across environments" principle from
`docs/ARCHITECTURE.md`.

## Building images

```bash
docker build -f apps/api/Dockerfile    -t clipforge-api:latest    .
docker build -f apps/worker/Dockerfile -t clipforge-worker:latest .
docker build -f apps/web/Dockerfile    -t clipforge-web:latest    .
```

Each Dockerfile builds from the monorepo root as its context (so it can pull
in `packages/shared` and `packages/database`), then produces a slim runtime
image. `apps/worker`'s runtime image additionally installs `ffmpeg` via apt.

## Reference production topology

`docker-compose.prod.yml` documents the equivalent service shape (2 API
replicas, 3 worker replicas, 2 web replicas) for environments that don't yet
have a full orchestrator. For a real production deployment, prefer:

- **Compute**: ECS/Fargate, Kubernetes, or a PaaS (Render/Fly/Railway) running
  the same three images, `api` and `worker` scaled independently.
- **Database**: managed Postgres (RDS, Cloud SQL, etc.) — apply migrations
  with `pnpm prisma:deploy` as a release step, never `prisma migrate dev`.
- **Redis**: managed Redis (ElastiCache, etc.) — must be reachable from every
  `api` and `worker` instance.
- **Object storage**: real S3 (or GCS/Azure Blob via an S3-compatible
  gateway) — leave `S3_ENDPOINT` unset to use AWS's default endpoint
  resolution; provide scoped IAM credentials rather than root keys.
- **Reverse proxy / CDN**: terminate TLS, serve `apps/web`'s static build
  (or put it behind a CDN directly), proxy `/api` to the `api` service.
  `apps/web/nginx.conf` shows the proxy shape used inside the `web`
  container itself if you're not using an external CDN/proxy.
- **Secrets**: a real secrets manager (AWS Secrets Manager, Vault, etc.)
  rather than a checked-in `.env` — `docker-compose.prod.yml`'s
  `.env.production` reference is a placeholder for however your platform
  injects environment variables.

## Release checklist

1. Run `pnpm prisma:deploy` against the target database (idempotent, safe to
   run every release).
2. Build and push the three images.
3. Roll out `api` and `worker` (worker first is safer if a migration changes
   data shape the worker depends on; API can tolerate brief version skew
   better since it doesn't hold long-running state).
4. Roll out `web`.
5. Verify `GET /healthz` and `GET /readyz` on the new `api` instances before
   directing traffic to them.

## Scaling

See `docs/ARCHITECTURE.md#10-scaling-strategy` and
`docs/BACKGROUND_JOBS.md#scaling-workers` — `api` and `worker` are both
stateless and horizontally scalable; `WORKER_CONCURRENCY` and queue
partitioning (separate queues per job type) are the main levers before
adding more worker replicas.
