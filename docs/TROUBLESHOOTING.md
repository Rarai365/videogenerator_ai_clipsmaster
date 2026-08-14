# Troubleshooting

## "Environment validation failed" on startup
`apps/api`/`apps/worker` validate `process.env` with Zod at boot and refuse
to start if a required variable is missing/too short (e.g.
`JWT_ACCESS_SECRET` under 32 characters). Check the printed field errors,
then fix your `.env` — see `docs/ENVIRONMENT_VARIABLES.md`.

## `ffmpeg`/`ffprobe: command not found` in the worker
The worker shells out to system FFmpeg. If running `apps/worker` outside
Docker, install it: `brew install ffmpeg` (macOS) / `apt install ffmpeg`
(Debian/Ubuntu) / `choco install ffmpeg` (Windows). The Docker image already
includes it.

## Uploads fail with a CORS error, or a video sits stuck in "UPLOADING" forever
The browser uploads the file directly to a signed MinIO URL (not proxied
through the API), so MinIO itself needs a CORS policy allowing your web
origin, or the browser silently blocks the `PUT` and the video never
progresses past `UPLOADING` (no error surfaces in the API logs, since the
API never sees the failed request). `docker-compose.yml` sets
`MINIO_API_CORS_ALLOW_ORIGIN: "*"` on the `minio` service to handle this —
if you're running MinIO yourself outside Docker Compose, start it with
`MINIO_API_CORS_ALLOW_ORIGIN=* minio server ...` (or restrict the origin to
your `WEB_APP_URL` in production instead of `*`). Also make sure
`S3_ENDPOINT=http://localhost:9000` (or your MinIO host) is set and that the
`minio-init` service has run (`docker compose up minio-init`, or just
`docker compose up` which runs it automatically) — it creates the four
required buckets. If you changed bucket names in `.env`, update the `mc mb`
commands in `docker-compose.yml`'s `minio-init` service to match.

## `Prisma Client did not initialize` / schema out of date
Run `pnpm prisma:generate` after pulling changes that touch
`packages/database/prisma/schema.prisma`, and `pnpm prisma:migrate` (dev) or
`pnpm prisma:deploy` (CI/prod) to apply pending migrations. If the generated
client and schema drift, delete `packages/database/generated` and re-run
`pnpm prisma:generate`.

## A video is stuck in "processing"
Check `GET /api/admin/jobs?status=RUNNING` (or `FAILED`) in the admin
dashboard, or `docker compose logs -f worker`. Common causes:
- The worker container isn't running (`docker compose up worker`).
- FFmpeg failed on a specific stage — the error is stored on the
  `ProcessingJob.errorMessage` and surfaced in `GET /api/admin/errors`.
- A configured real AI provider (`STT_PROVIDER=openai`, etc.) is missing its
  API key or hit a rate limit — check worker logs for the provider's error
  message. Switch back to `mock` to confirm the rest of the pipeline works.

## `401 Unauthorized` immediately after logging in
The access token is held in memory only (not `localStorage`) and is lost on
a hard page reload; `AuthContext` calls `POST /api/auth/refresh` on mount to
silently re-establish it from the httpOnly refresh cookie. If that's also
failing, check that `WEB_APP_URL` matches the origin you're actually loading
the SPA from (CORS + cookie `SameSite`/`Secure` settings are origin-sensitive)
and that cookies aren't being blocked (third-party cookie blocking doesn't
apply here since it's first-party, but browser privacy settings or a
mismatched `COOKIE_DOMAIN` can still break it).

## `403 CSRF token validation failed`
Every mutating request needs the `x-csrf-token` header to match the
`csrf_token` cookie, which is only issued on login/refresh (see
`docs/AUTHENTICATION.md`). If you're calling the API directly (e.g. via
`curl`/Postman) rather than through the SPA, you'll need to read the
`csrf_token` cookie from a prior login/refresh response and pass it back
explicitly.

## AI provider errors (`OPENAI_API_KEY is not set`, `401` from a provider)
Real provider adapters throw a clear error naming the missing/invalid env
var (`packages/shared/src/ai/providers/*.ts`). Either supply a valid key or
set `STT_PROVIDER=mock` / `CONTENT_ANALYSIS_PROVIDER=mock` to fall back to
the deterministic mock pipeline.

## Tests fail with a database connection error
`apps/api`'s test suite needs a real Postgres + Redis (see
`docs/TESTING.md`) — start them with `docker compose up -d postgres redis`
before running `pnpm --filter @clipforge/api test`.
