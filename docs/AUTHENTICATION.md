# Authentication

Implementation: `apps/api/src/services/authService.ts`,
`apps/api/src/routes/auth.routes.ts`, `apps/api/src/middleware/auth.ts`.

## Model

- **Passwords**: bcrypt, cost factor 12. Never logged, never returned in any
  API response.
- **Access token**: short-lived JWT (15 minutes by default,
  `JWT_ACCESS_TTL_SECONDS`), signed with `JWT_ACCESS_SECRET`, sent in the
  `Authorization: Bearer` header, held only in memory in the browser
  (`apps/web/src/lib/apiClient.ts` — never in `localStorage`).
- **Refresh token**: opaque 256-bit random value. The server stores only its
  SHA-256 hash; the raw value lives in an `httpOnly`, `Secure` (prod),
  `SameSite=Strict` cookie scoped to `/api/auth`. Every refresh **rotates**
  the token (old one is marked revoked and linked via
  `replacedByTokenHash`); presenting an already-revoked token revokes the
  entire session family for that user, since that's a signal of token theft.
- **CSRF**: double-submit cookie. `csrf_token` is a JS-readable but HMAC-signed
  cookie; state-changing requests must echo it back as the `x-csrf-token`
  header. `register`/`login`/`refresh`/`password-reset/*` are exempt (no
  session exists yet to protect); every other mutating endpoint is covered
  once a session exists — see `apps/api/src/middleware/csrf.ts`.

## Flows

### Register → login
`POST /api/auth/register` creates the user (bcrypt hash, `TRIALING`
subscription on the seeded `free` plan) and an email verification token. No
email provider is wired up by default — the verification link is returned
directly in the response outside production (`devOnlyVerificationToken`) so
the flow is fully testable locally; production deployments must wire a real
email adapter and stop returning that field (already gated on
`NODE_ENV !== "production"`).

### Login
`POST /api/auth/login` checks `LoginAttempt` history (5 failures in 15
minutes → 429) before verifying the password, records the attempt either
way, issues access + refresh + CSRF tokens.

### Silent refresh
The SPA calls `POST /api/auth/refresh` on load (`AuthContext.bootstrap`) to
exchange the refresh cookie for a fresh access token without requiring the
user to re-enter credentials — this is what makes page reloads "stay logged
in."

### Password reset
`POST /api/auth/password-reset/request` always returns 200 regardless of
whether the email exists (no account enumeration). The reset token is
single-use, hashed at rest, 1-hour TTL. `password-reset/confirm` revokes
**all** of that user's refresh tokens, forcing re-login everywhere.

### Change password (authenticated)
`PATCH /api/auth/change-password` requires the current password and does not
revoke other sessions (unlike a forced reset).

## Authorization

- `requireAuth` middleware verifies the JWT and attaches `req.user =
  { sub, role, email }`.
- `requireRole('ADMIN')` gates `/api/admin/*`.
- Ownership checks are enforced per-route (e.g. `prisma.clip.findFirst({
  where: { id, userId: req.user.sub } })`) rather than relying on IDs alone
  being unguessable.

## Rate limiting

`apps/api/src/middleware/rateLimit.ts` uses `express-rate-limit` backed by a
Redis store, applied per-route-group: `authRateLimiter` (10/15min on
auth endpoints), `uploadRateLimiter` (20/hour), and a general
`generalApiRateLimiter` (120/min) applied to all `/api/*` routes.
