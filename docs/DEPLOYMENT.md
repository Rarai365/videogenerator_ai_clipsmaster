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
  `apps/web/nginx.conf.template` shows the proxy shape used inside the `web`
  container itself if you're not using an external CDN/proxy — the proxy
  target is templated via the `API_PROXY_PASS` env var (envsubst, applied by
  the official nginx image's entrypoint) specifically because different
  platforms resolve service-to-service networking differently: Docker
  Compose gives you a bare service name (`api`), Railway needs
  `<service>.railway.internal`, etc.
- **Secrets**: a real secrets manager (AWS Secrets Manager, Vault, etc.)
  rather than a checked-in `.env` — `docker-compose.prod.yml`'s
  `.env.production` reference is a placeholder for however your platform
  injects environment variables.

## Deploying to Railway

Railway is a good fit for this app's shape (long-running API + worker
processes, one-click managed Postgres/Redis) without needing to hand-roll
Kubernetes/ECS. It has no built-in S3-compatible object storage, so pair it
with an external one (Cloudflare R2 is the simplest - S3-compatible API,
generous free tier).

1. **Object storage**: create a Cloudflare R2 bucket (or AWS S3) and an API
   token/access key. You'll need the endpoint, access key, secret key, and
   bucket name for the env vars below - create four buckets matching
   `S3_BUCKET_ORIGINALS`/`_CLIPS`/`_THUMBNAILS`/`_EXPORTS` (or one bucket with
   your own prefixing scheme if you adapt the storage keys).

2. **Create a Railway project** from this GitHub repo, then add managed
   **Postgres** and **Redis** databases from Railway's plugin catalog - it
   auto-generates `DATABASE_URL`/`REDIS_URL` variables you'll reference below.

3. **Create three services**, all pointing at the same GitHub repo, each
   with a different **Dockerfile Path** under Settings → Build (leave the
   build **root/context as the repo root** - the Dockerfiles `COPY`
   `packages/shared`/`packages/database` relative to it, so don't set a
   per-service "Root Directory"):
   - `api` → Dockerfile path `apps/api/Dockerfile`
   - `worker` → Dockerfile path `apps/worker/Dockerfile`
   - `web` → Dockerfile path `apps/web/Dockerfile`

4. **Networking**: only generate a public domain for `web` (Settings →
   Networking → Generate Domain). Leave `api` and `worker` private - the
   frontend must stay same-origin with the API for cookie-based
   auth/CSRF to work, which is why `web`'s nginx proxies `/api` to `api`
   over Railway's private network instead of exposing `api` publicly.

5. **Environment variables** (Settings → Variables), per service:

   **api**:
   ```
   NODE_ENV=production
   PORT=4000
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   REDIS_URL=${{Redis.REDIS_URL}}
   WEB_APP_URL=https://<your-web-service>.up.railway.app
   API_PUBLIC_URL=http://api.railway.internal:4000
   JWT_ACCESS_SECRET=<openssl rand -hex 32>
   CSRF_SECRET=<openssl rand -hex 32>
   TOKEN_ENCRYPTION_KEY=<openssl rand -hex 32>
   S3_ENDPOINT=<your R2/S3 endpoint>
   S3_ACCESS_KEY_ID=<...>
   S3_SECRET_ACCESS_KEY=<...>
   S3_BUCKET_ORIGINALS=clipforge-originals
   S3_BUCKET_CLIPS=clipforge-clips
   S3_BUCKET_THUMBNAILS=clipforge-thumbnails
   S3_BUCKET_EXPORTS=clipforge-exports
   ```
   (use Railway's variable-reference syntax `${{Postgres.DATABASE_URL}}` /
   `${{Redis.REDIS_URL}}` so these stay in sync automatically if the
   database plugins are ever recreated.)

   **worker**: same `DATABASE_URL`, `REDIS_URL`, `TOKEN_ENCRYPTION_KEY`, and
   `S3_*` variables as `api` (worker needs no `PORT`/`JWT_*`/`CSRF_*`).

   **web**: `API_PROXY_PASS=http://api.railway.internal:4000` (this is a
   *build/runtime* var read by nginx's entrypoint, not the app itself -
   `api.railway.internal` only resolves if your API service is literally
   named `api`; adjust to match whatever you named it).

6. **Run migrations** from your machine using the Railway CLI, against the
   real production database, before the app receives traffic:
   ```bash
   npm i -g @railway/cli
   railway login
   railway link          # select this project
   railway run --service api pnpm --filter @clipforge/database exec prisma migrate deploy
   railway run --service api pnpm --filter @clipforge/database exec tsx prisma/seed.ts   # optional: seed plans/demo/admin
   ```

7. **Deploy** - Railway builds and deploys automatically on push to `main`
   once services are created. Watch each service's Deploy Logs for the
   first build (expect several minutes - the worker image also installs
   FFmpeg via apt).

8. Visit the `web` service's public URL. If login/CSRF fails, double-check
   `WEB_APP_URL` on `api` exactly matches the web service's actual public
   URL (CORS + cookie origin checks are strict by design - see
   `docs/SECURITY.md`).

## Deploying to Render

Render is also a good fit for this app's shape. Its private-networking
hostname is simpler than Railway's (just the service name, no suffix), and
it has a native Background Worker resource type that matches `apps/worker`
exactly. Like Railway, it has no built-in S3-compatible storage - pair it
with Cloudflare R2 or AWS S3 (see step 1 in the Railway section above; the
same bucket setup applies here).

1. **Object storage**: same as the Railway section above - create an R2 (or
   S3) bucket and four sub-buckets/prefixes, note the endpoint/keys.

2. **Managed databases**: from the Render dashboard, create a **PostgreSQL**
   instance and a **Key Value** (Redis-compatible) instance. Note each
   one's **Internal Connection String** (shown on the resource's page) -
   these only work from other Render services in the same account/region,
   which is what you want.

3. **Create three services**, all pointing at this GitHub repo
   (`Rarai365/videogenerator_ai_clipsmaster`), each as a **Docker**-runtime
   service with a different Dockerfile path. Leave the Docker **build
   context as the repo root** - don't set a root directory, since the
   Dockerfiles `COPY` `packages/shared`/`packages/database` relative to it.

   | Service name | Render type | Dockerfile Path |
   |---|---|---|
   | `api` | **Private Service** | `apps/api/Dockerfile` |
   | `worker` | **Background Worker** | `apps/worker/Dockerfile` |
   | `web` | **Web Service** | `apps/web/Dockerfile` |

   `api` as Private Service keeps it unreachable from the public internet
   (same reasoning as Railway: the frontend must stay same-origin with the
   API for cookie-based auth/CSRF to work). `worker` as Background Worker
   means Render doesn't expect it to bind to a port or respond to health
   checks - it just runs the process.

4. **Environment variables**, per service:

   **api** (Settings → Environment):
   ```
   NODE_ENV=production
   PORT=4000
   DATABASE_URL=<Postgres Internal Connection String>
   REDIS_URL=<Key Value Internal Connection String>
   WEB_APP_URL=https://<your-web-service>.onrender.com
   API_PUBLIC_URL=http://api:4000
   JWT_ACCESS_SECRET=<openssl rand -hex 32>
   CSRF_SECRET=<openssl rand -hex 32>
   TOKEN_ENCRYPTION_KEY=<openssl rand -hex 32>
   S3_ENDPOINT=<your R2/S3 endpoint>
   S3_ACCESS_KEY_ID=<...>
   S3_SECRET_ACCESS_KEY=<...>
   S3_BUCKET_ORIGINALS=clipforge-originals
   S3_BUCKET_CLIPS=clipforge-clips
   S3_BUCKET_THUMBNAILS=clipforge-thumbnails
   S3_BUCKET_EXPORTS=clipforge-exports
   ```
   Setting `PORT` explicitly (rather than relying on Render's default)
   keeps the port predictable so `web`'s proxy target below matches it.

   **worker**: same `DATABASE_URL`, `REDIS_URL`, `TOKEN_ENCRYPTION_KEY`, and
   `S3_*` variables as `api` (no `PORT`/`JWT_*`/`CSRF_*` needed).

   **web**:
   ```
   API_PROXY_PASS=http://api:4000
   ```
   Render's private-networking hostname for a service is just its name
   (unlike Railway's `.railway.internal` suffix) - if this doesn't resolve,
   check the `api` service's **Connect** tab, which shows its exact internal
   address to use instead.

5. **Run migrations** before the app receives traffic. Render's **Pre-Deploy
   Command** (Settings → Pre-Deploy Command, on the `api` service) runs
   before each deploy goes live, so set it to:
   ```
   pnpm --filter @clipforge/database exec prisma migrate deploy
   ```
   For one-off tasks like seeding, use the `api` service's **Shell** tab in
   the Render dashboard:
   ```bash
   pnpm --filter @clipforge/database exec tsx prisma/seed.ts
   ```

6. **Deploy** - Render builds automatically on push to `main` once services
   are created (it already has this repo's latest push). First build takes
   a few minutes - the worker image also installs FFmpeg via apt. Watch
   each service's **Logs** tab.

7. Visit the `web` service's `.onrender.com` URL. Same troubleshooting note
   as Railway: if login/CSRF fails, the #1 cause is `WEB_APP_URL` on `api`
   not exactly matching web's actual public URL.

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
