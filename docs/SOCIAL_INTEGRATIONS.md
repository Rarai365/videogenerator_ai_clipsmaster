# Social Media Integrations

## Capability matrix

`apps/api/src/services/socialPlatforms.ts` is the single source of truth the
UI reads from (`GET /api/social/capabilities`) — the frontend never
hard-codes which platforms support direct publishing:

| Platform | Direct publish? | Scheduling? | Notes |
|---|---|---|---|
| YouTube Shorts | Yes | Yes | YouTube Data API v3 resumable upload. |
| Facebook Reels | Yes | No | Meta Graph API `video_reels` endpoint on a connected Page. |
| Instagram Reels | Only if `META_APP_ID`/`META_APP_SECRET` configured **and** the connected account has content-publishing permissions | No | Requires a Business/Creator account + Meta app review. |
| TikTok | No | No | TikTok's Content Posting API requires per-app platform audit approval that can't be pre-granted here. |

Platforms without direct-publish support are never given a fake "Publish"
button — the publishing UI shows "Export & upload manually" instead
(`apps/web/src/pages/PublishingPage.tsx`).

## OAuth connect flow

`POST /api/social/:platform/connect`:
- If `GOOGLE_CLIENT_ID`/`META_APP_ID` are configured, returns a real
  authorization URL (`getOAuthAuthorizeUrl` in
  `apps/api/src/services/socialPlatforms.ts`) for the client to redirect to.
- Otherwise (including always for TikTok), creates a clearly-labeled
  **mock connection** (`displayName` includes "(mock connection)") so the
  full publish workflow is exercisable in local development without any
  real credentials.

A production deployment implementing the real callback exchange should add
`GET /api/social/:platform/callback` handlers that exchange the returned
`code` for access/refresh tokens, encrypt them
(`apps/api/src/lib/crypto.ts#encryptSecret`), and store them on
`SocialAccount`. The connect-URL generation is already wired; the callback
handler is the next concrete step (see `docs/FUTURE_IMPROVEMENTS.md`).

## Token storage

`SocialAccount.accessTokenEnc`/`refreshTokenEnc` are AES-256-GCM encrypted
at rest and are **never** included in any API response to the frontend
(`GET /api/social/accounts` only returns id/platform/displayName/
connectedAt/supportsDirectPublish). Only the worker process decrypts a token,
and only at the moment it calls a platform's publish API
(`apps/worker/src/workers/publishingWorker.ts`).

## Publishing

`POST /api/social/publish` validates the clip is `READY`, the account is
connected and `supportsDirectPublish`, then creates a `PublishingJob` and
enqueues it. `apps/worker/src/services/socialPublishAdapters.ts` implements:

- `MockPublishAdapter` — used automatically for any mock-connected account (simulated latency, fake post ID).
- `YouTubePublishAdapter` — real resumable upload against the YouTube Data API.
- `MetaPublishAdapter` — real call against the Graph API `video_reels` endpoint.

`resolveAdapter` in `publishingWorker.ts` picks the adapter based on whether
the connected account's `externalAccountId` starts with `mock-`.

## Analytics & feedback loop

`apps/worker/src/workers/analyticsSyncWorker.ts` runs a recurring sweep
(every 15 minutes) that updates `PublishingAnalytics` for every `PUBLISHED`
job. The mock implementation generates plausible, monotonically-increasing
numbers; a real deployment would call the YouTube Analytics API / Graph API
insights edge here. This is the concrete extension point for the
per-user feedback loop described in `docs/ARCHITECTURE.md` — the schema
(`UsageRecord`, `PublishingAnalytics`) already supports biasing future
candidate ranking by a user's historical performance, though that ranking
adjustment itself is not implemented (see `docs/FUTURE_IMPROVEMENTS.md`).
