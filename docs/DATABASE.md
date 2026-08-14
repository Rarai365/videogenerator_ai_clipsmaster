# Database Schema

Full source of truth: `packages/database/prisma/schema.prisma`. This
document is a navigable overview.

## Entity groups

### Identity & access
- **User** — email/password (bcrypt), role (`USER`/`ADMIN`/`SUPPORT`), suspension flag.
- **RefreshToken** — hashed (SHA-256), rotated on every use, revocable; `replacedByTokenHash` links rotation chains for theft detection.
- **PasswordResetToken**, **EmailVerificationToken** — single-use, time-limited, hashed.
- **LoginAttempt** — every login attempt (success/failure) with IP, used for rate limiting/lockout.
- **AuditLog** — generic `(userId, action, targetType, targetId, metadata, ipAddress, createdAt)` trail for auth, publishing, and account actions.

### Content
- **Project** — optional grouping of videos/clips ("collections").
- **Video** → **VideoMetadata** (1:1: duration, resolution, fps, codecs).
- **Transcript** (1:1 with Video) → **Speaker** (diarization labels) and **TranscriptSegment** (sentence-level, with a `words` JSON column of word-level timestamps).

### Processing
- **ProcessingJob** — one per video-processing run; `status`, `currentStage`, `progressPct` drive the frontend's progress tracker.
- **ProcessingJobEvent** — append-only stage history, so a client that reconnects mid-processing can replay progress.

### Clips
- **Clip** — the central entity: time range, status, `parentClipId` self-relation for "alternative versions" / regenerations.
- **ClipCategoryAssignment** — many labels per clip with confidence (`@@unique([clipId, label])`).
- **ClipScore** (1:1) — every scoring factor stored individually so the UI can render the full breakdown, plus a plain-language `explanation`.
- **CaptionSet** (1:1) → **CaptionWord** — word-level caption timing used for ASS subtitle burn-in and for client-side highlight rendering.
- **ClipMetadata** (1:1) — title, hooks (JSON array), description, caption, hashtags, quote + `quoteVerified` flag, keywords, `whyItWorks`.
- **ClipMusicRecommendation** — ranked list of recommended tracks per clip.
- **EditConfig** (1:1) — the mutable "current state" of a clip's edit (trim range, aspect ratio, crop keyframes, caption style, overlays, music/volume settings) that the renderer reads from.

### Delivery
- **Export** — one row per rendered export (preset, resolution/fps/bitrate, watermark/caption flags, output location).
- **SocialAccount** — OAuth connection per platform; tokens stored **encrypted** (AES-256-GCM), never returned to the client.
- **PublishingJob** — one row per publish/schedule attempt → **PublishingAnalytics** (1:1, views/likes/comments/shares/watch time/engagement rate).

### Commerce
- **SubscriptionPlan** — admin-configurable pricing/limits (no hard-coded pricing in application code).
- **Subscription** (1:1 with User) — current plan + billing period.
- **UsageRecord** — append-only usage ledger (`metric`, `amount`, `periodKey`), aggregated per month to enforce plan limits (see `apps/api/src/services/usageService.ts`).

### Ops
- **AdminAction** — admin-specific audit trail (suspensions, role changes, plan edits, job retries), separate from the general `AuditLog` for easy admin-activity review.

## Indexing rationale

- `User.role` — admin user listing/filtering.
- `Video(userId, status)`, `Clip(userId, status)`, `Clip(userId, createdAt)` — the two dominant access patterns (dashboard/library queries) are always scoped to a user and filtered/sorted by one of these.
- `ProcessingJobEvent(jobId, createdAt)`, `TranscriptSegment(transcriptId, startMs)`, `CaptionWord(captionSetId, startMs)` — ordered retrieval within a parent entity.
- `AuditLog(userId, createdAt)` and `AuditLog(action, createdAt)` — support both "this user's history" and "all occurrences of this action" admin queries.
- `LoginAttempt(email, createdAt)` / `(ipAddress, createdAt)` — rate-limit lookups.

## Constraints

- Cascading deletes (`onDelete: Cascade`) for strictly-owned children (tokens, transcript segments, clip sub-entities) so deleting a `User`/`Video`/`Clip` cleans up correctly.
- `onDelete: SetNull` where history should survive its parent (e.g. `AuditLog.userId`, `LoginAttempt.userId`, `Clip.projectId`).
- `@@unique([clipId, label])` on `ClipCategoryAssignment` prevents duplicate category rows.
- `@@unique([userId, platform, externalAccountId])` on `SocialAccount` prevents connecting the same external account twice.
- Money/size fields are integers (cents, bytes, seconds) — never floats — to avoid rounding drift.

## Migrations & seed data

```bash
pnpm prisma:migrate   # dev: creates + applies a migration from schema changes
pnpm prisma:deploy    # CI/prod: applies existing migrations without prompting
pnpm prisma:seed      # seeds free/creator/pro plans + admin + demo user
```

Migration files live in `packages/database/prisma/migrations/`. The initial
migration (`20260814153057_init`) is committed; run `pnpm prisma:migrate`
after future schema changes to generate the next one.
