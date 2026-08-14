# API Reference

Base URL: `/api`. All authenticated endpoints require `Authorization: Bearer
<accessToken>`. All state-changing requests (except `register`/`login`/
`refresh`/`password-reset/*`) require the CSRF double-submit header
`x-csrf-token` matching the `csrf_token` cookie (see
[`docs/SECURITY.md`](SECURITY.md)).

## Auth — `/api/auth`

| Method & path | Auth | Description |
|---|---|---|
| `POST /register` | — | Create an account. Rate-limited. |
| `POST /login` | — | Returns `{ user, accessToken }`; sets httpOnly refresh + CSRF cookies. Rate-limited, tracks failed attempts. |
| `POST /refresh` | refresh cookie | Rotates the refresh token, returns a new access token. |
| `POST /logout` | refresh cookie | Revokes the current refresh token. |
| `POST /password-reset/request` | — | Always returns 200 regardless of whether the email exists. |
| `POST /password-reset/confirm` | — | Consumes a reset token, revokes all sessions. |
| `PATCH /change-password` | ✓ | Requires current password. |
| `GET /me` | ✓ | Current user profile. |

## Projects — `/api/projects`

| Method & path | Description |
|---|---|
| `GET /` | List the caller's projects with video/clip counts. |
| `POST /` | Create a project. |
| `DELETE /:id` | Delete a project (videos/clips are un-grouped, not deleted). |

## Videos — `/api/videos`

| Method & path | Description |
|---|---|
| `POST /initiate-upload` | Validates size/type/plan limits, creates a `Video` row, returns a signed S3 PUT URL. |
| `POST /:id/complete-upload` | Marks the video `PROCESSING`, creates a `ProcessingJob`, enqueues the pipeline. |
| `GET /` | List the caller's videos with latest processing job. |
| `GET /:id` | Video detail incl. metadata, all processing jobs, and generated clips. |
| `GET /:id/jobs/:jobId/events` | Full stage-by-stage progress history for a job. |
| `DELETE /:id` | Deletes the video and its stored original. |

## Clips — `/api/clips`

| Method & path | Description |
|---|---|
| `GET /` | List/filter clips — query params: `category`, `status`, `projectId`, `favoriteOnly`, `minScore`, `minDurationSec`, `maxDurationSec`. |
| `GET /:id` | Clip detail incl. score breakdown, categories, metadata, music recs, edit config, captions. |
| `GET /:id/playback-url` | Short-lived signed URL for the rendered clip (and thumbnail). |
| `PATCH /:id/favorite` | Toggle favorite. |
| `PATCH /:id/rename` | Update the clip's title. |
| `PATCH /:id/project` | Move to a project/collection. |
| `PUT /:id/edit-config` | Update trim/crop/captions/music/text/volume settings. |
| `POST /:id/re-render` | Re-renders the clip from its current edit config. |
| `POST /:id/duplicate` | Creates an editable copy (`parentClipId` links back to the original) and renders it. |
| `DELETE /:id` | Deletes the clip and its stored file. |

## Exports — `/api/exports`

| Method & path | Description |
|---|---|
| `POST /` | Starts a platform-preset or custom export render. |
| `GET /` | List the caller's exports. |
| `GET /:id` | Export detail + signed download URL once `COMPLETED`. |

## Social & publishing — `/api/social`

| Method & path | Description |
|---|---|
| `GET /capabilities` | Honest per-platform capability matrix (direct publish vs. export-only). |
| `GET /accounts` | Connected accounts. |
| `POST /:platform/connect` | Starts OAuth (real redirect if client credentials are configured) or creates a labeled mock connection for local dev. |
| `DELETE /accounts/:id` | Disconnects (revokes) an account. |
| `POST /publish` | Publishes (or schedules) a ready clip to a connected, direct-publish-capable account. |
| `GET /publishing-jobs` | Publishing history + analytics. |

## Subscription & usage — `/api/subscription`

| Method & path | Description |
|---|---|
| `GET /` | Current plan + this-period usage totals. |
| `GET /plans` | Active plans. |
| `POST /change-plan` | Switches the caller's plan (demo/local; production would gate this on a payment webhook). |

## Admin — `/api/admin` (requires `ADMIN` role)

| Method & path | Description |
|---|---|
| `GET /users` | Search/list users with plan and usage counts. |
| `PATCH /users/:id/suspend` | Suspend/unsuspend. |
| `PATCH /users/:id/role` | Change role. |
| `GET /jobs` | Processing jobs, optionally filtered by status. |
| `POST /jobs/:id/retry` | Re-queues a failed job. |
| `GET /usage/overview` | Platform-wide counts + live BullMQ queue depths. |
| `GET /plans` / `PUT /plans/:key` | View/edit plan pricing & limits. |
| `GET /audit-log` | Recent audit log entries. |
| `GET /errors` | Recent failed jobs/exports/publishing attempts. |

## Error format

```json
{ "error": "Human-readable message.", "details": { "fieldErrors": { "...": ["..."] } } }
```

`details` is only present for Zod validation failures (HTTP 400).

## Health

- `GET /healthz` — liveness, no auth.
- `GET /readyz` — readiness, no auth.
