# Security

This document summarizes the controls implemented and where to find them.
See also `docs/AUTHENTICATION.md` for the auth-specific detail.

## Transport & headers
- `helmet()` sets standard security headers on every response.
- CORS is locked to `WEB_APP_URL` with `credentials: true` (no wildcard
  origins) — `apps/api/src/app.ts`.
- HTTPS is expected to be terminated at the load balancer/reverse proxy in
  staging/production (see `docs/DEPLOYMENT.md`); cookies set `Secure` when
  `NODE_ENV=production`.

## AuthN/AuthZ
- Passwords: bcrypt (cost 12).
- Sessions: short-lived JWT access tokens + rotating, hashed, revocable
  refresh tokens (see `docs/AUTHENTICATION.md`).
- CSRF: signed double-submit cookie on all authenticated mutating routes.
- RBAC: `USER` / `ADMIN` / `SUPPORT` roles enforced by middleware; every
  data-access route additionally filters by `userId` so authorization can't
  be bypassed by guessing another user's resource ID.

## Input validation
Every request body is validated with a Zod schema
(`packages/shared/src/validation/schemas.ts`) via the `validateBody`/
`validateQuery` middleware before it reaches a route handler — no raw
`req.body` is ever passed to Prisma.

## Injection & XSS
- SQL/NoSQL injection: structurally mitigated by Prisma's parameterized
  query builder (no raw string-concatenated queries).
- XSS: React escapes all rendered text by default; no `dangerouslySetInnerHTML`
  is used anywhere in `apps/web`. User-authored caption/overlay text is only
  ever rendered as plain text or as escaped ASS subtitle content
  (`apps/worker/src/media/captions.ts` strips `{`/`}` to prevent ASS
  override-tag injection into burned-in captions).

## File upload safety
- MIME type allow-list + file-extension cross-check
  (`initiateVideoUploadSchema`, `apps/api/src/routes/video.routes.ts`).
- Size ceiling enforced server-side (`MAX_UPLOAD_BYTES`), independent of any
  client-side check.
- Duration ceiling enforced once real metadata is available
  (`MAX_VIDEO_DURATION_SECONDS`, checked in the worker after `ffprobe`).
- Files are uploaded directly to a **private** S3/MinIO bucket via a
  short-lived signed PUT URL — the API server never proxies raw file bytes
  through itself, and objects are never publicly readable; all reads use
  short-lived signed GET URLs (`storage.getDownloadUrl`, 15-minute default
  expiry).
- Malware scanning: the architecture reserves a hook for this
  (`docs/FUTURE_IMPROVEMENTS.md`) — plug a ClamAV or cloud AV adapter into
  the `validating` pipeline stage before wider rollout with untrusted
  uploaders.

## Secrets
- No API key or OAuth secret is ever sent to the browser — the frontend only
  ever talks to `apps/api`, which holds all provider credentials
  server-side.
- Social platform OAuth tokens are encrypted at rest with AES-256-GCM
  (`apps/api/src/lib/crypto.ts`, `TOKEN_ENCRYPTION_KEY`) before being stored,
  and decrypted only inside the worker process that calls the platform API.
- `.env` is gitignored; `.env.example` documents every required variable
  with no real secrets committed.
- `env.ts` (both `api` and `worker`) validates all required secrets are
  present and well-formed (minimum lengths) at boot via Zod, failing fast
  rather than running with a missing/weak secret.

## Logging
- `morgan` access logs are enabled but auth request bodies are never logged
  (only the method/path/status line); passwords and tokens never appear in
  application logs.
- Unhandled errors are logged server-side but only a generic message (plus,
  outside production, the error detail) is returned to the client
  (`apps/api/src/middleware/errorHandler.ts`).

## Rate limiting
See `docs/AUTHENTICATION.md#rate-limiting`. Redis-backed so limits are
consistent across horizontally-scaled API replicas.

## Audit trail
Every authentication event, publishing action, subscription change, and
admin action writes an `AuditLog` (or `AdminAction`) row — reviewable via
`GET /api/admin/audit-log` in the admin dashboard.

## Known gaps / next steps
See `docs/FUTURE_IMPROVEMENTS.md` — notably: no malware-scanning adapter
wired by default, no WAF/DDoS layer (expected to be provided by the
production reverse proxy/CDN), and no automated dependency-vulnerability
scanning configured in CI yet.
