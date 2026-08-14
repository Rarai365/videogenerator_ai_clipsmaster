# Product Requirements Document — AI Viral Clip Generator

## 1. Problem Statement

Creators and social teams spend hours manually scrubbing long-form video (podcasts,
interviews, webinars, livestreams) to find short-form-worthy moments, then more hours
cutting, reframing, captioning, and formatting each clip per platform. Existing AI
clipping tools automate parts of this but are frequently criticised for opaque scoring,
rigid categorisation, editing tools that are too shallow to avoid a second pass in a
"real" editor, and publishing claims that overstate what platform APIs actually allow.

## 2. Goals

1. Reduce time from "long video" to "several publish-ready short clips" to minutes of
   AI processing plus a short editing pass, not hours of manual scrubbing.
2. Make the AI's decisions legible: every score and every generated piece of text is
   explainable and traceable to the source content.
3. Support the four dominant short-form surfaces (Reels, Shorts, Facebook Reels, TikTok)
   with correct formats and honest publishing capability per platform.
4. Keep users in control — nothing is auto-published without explicit user action, and
   every AI output is editable.

## 3. Non-Goals

- We do not claim to predict actual view counts or guarantee virality.
- We do not attempt full professional NLE feature parity (multi-track compositing,
  colour grading, keyframed effects beyond crop/text) — the editor targets the 20% of
  functionality that covers most short-form needs.
- We do not bypass platform publishing rules; where an API doesn't allow it, we don't
  fake it.

## 4. Target Users

- **Solo creators / podcasters** who publish long episodes and want short-form
  distribution without hiring an editor.
- **Social media managers** at small/mid businesses repurposing webinars, interviews,
  and events.
- **Agencies** managing clipping for multiple clients (multi-project support).

## 5. Core User Journeys

### 5.1 Onboarding
1. User lands on marketing page, understands the value prop, signs up.
2. Guided first-upload flow explains: upload → AI analysis → review clips → edit →
   export/publish.
3. User uploads their first video (or picks a sample video to try the product without
   uploading anything).

### 5.2 Upload & Processing
1. User drags a video onto the upload page (resumable/chunked upload, progress bar).
2. Backend validates format/size, creates a `Video` + `ProcessingJob`, returns
   immediately — browser is never blocked.
3. Processing page shows a live stage tracker ("Extracting audio," "Transcribing,"
   "Finding interesting moments," "Scoring clips," "Rendering," …) with the ability to
   navigate away; a notification/badge shows completion.

### 5.3 Clip Review
1. Clip library shows a grid: thumbnail, duration, detected categories, AI Content
   Potential Score, title, transcript preview, status.
2. Filters: category, duration, score range, date, status. Sort by score/date.
3. Card actions: favourite, rename, duplicate, delete, regenerate, create alternative
   version, move to project/collection.
4. Clicking a clip opens the editor.

### 5.4 Editing
1. Preview player with the rendered (or live-preview composited) clip.
2. Trim handles on a timeline; word-level transcript shown beneath for precise trimming.
3. Reframe: automatic crop path shown as an overlay; drag to override per segment.
4. Captions: choose a style template, font, colour, highlight mode (word-by-word or
   phrase); edit text inline.
5. Text/emoji/logo overlay placement.
6. Music: preview AI-recommended tracks against the clip, adjust volume, mute original
   audio in ranges, replace/remove music.
7. Metadata panel: title, 3 alternative hooks (pick one or edit), description, caption,
   hashtags, on-screen quote, "why this clip" rationale, category badges, full score
   breakdown.
8. Save updates an `EditConfig`; "Generate a stronger version" re-invokes AI generation
   with the current edit as context for low-scoring clips.

### 5.5 Export
1. Choose platform preset (Instagram Reels / TikTok / YouTube Shorts / Facebook Reels)
   or custom resolution/fps/bitrate/aspect ratio.
2. Toggle watermark (plan-dependent), caption burn-in vs. separate file.
3. Backend renders final file, validates output, presents download link (signed URL).

### 5.6 Publishing
1. Pick a connected platform (OAuth-connected in Account Settings).
2. Edit title/caption/hashtags per platform if desired.
3. Publish now or schedule (where the platform API supports scheduling).
4. Platforms without direct publish support show "Export & upload manually" instead of a
   fake publish button.

### 5.7 Analytics & Feedback Loop
1. For connected platforms with analytics permissions, the dashboard pulls views,
   likes, comments, shares, watch time, engagement rate on a schedule.
2. This performance data is stored and used to bias future candidate ranking for that
   user (e.g. weight categories/durations that historically performed better for them).
3. UI always frames this as "content potential," never a guarantee.

### 5.8 Account, Billing, Admin
1. Account settings: profile, password, connected social accounts, notification prefs.
2. Subscription/usage: current plan, processing minutes used/remaining, clips generated,
   storage used, upgrade/downgrade.
3. Admin dashboard (role-gated): user management, job monitoring incl. failed jobs with
   retry, AI/API usage stats, plan configuration, storage consumption, error logs,
   account suspension, audit log viewer.

## 6. Functional Requirements

### 6.1 Authentication
- Email+password registration with email verification token (mocked email adapter
  logs/returns the link in dev).
- Login with rate limiting and lockout after repeated failures.
- Password reset via time-limited single-use token.
- Session via short-lived JWT access token + rotating refresh token.
- Account roles: `USER`, `ADMIN`, `SUPPORT`.

### 6.2 Video Upload
- Supported formats: mp4, mov, webm, mkv (validated by container+codec, not just
  extension).
- Size ceiling and duration ceiling configurable per plan.
- Chunked/resumable upload to object storage via signed multipart URLs.
- Upload progress in UI.

### 6.3 AI Processing Pipeline
- Async job creation, stage-by-stage progress persisted and streamed to the client.
- Transcription with word-level timestamps and (where supported) speaker labels.
- Dynamic multi-label category detection from an open taxonomy — never forces a video
  into categories it doesn't contain.
- Candidate segment generation honouring configurable target durations: 15/30/45/60/90/
  180s, defaulting to the 30–60s band.
- Silence/filler-word trimming that preserves natural speech rhythm (configurable
  aggressiveness).
- Grounded quote/hook generation with transcript-offset verification.
- Multi-factor AI Content Potential Score with visible factor breakdown and rationale.
- Music recommendation with mood/tempo/intensity/suggested-volume metadata.

### 6.4 Editor
- Trim, reframe/crop (auto + manual), caption style/template/font/colour, word or
  phrase caption highlighting, text/emoji/logo overlays, music volume/replace/remove,
  original-audio volume/mute ranges, basic transitions between preserved segments,
  editable AI-generated text fields.

### 6.5 Clip Library
- Grid/list view, filter/sort, favourite/rename/duplicate/delete/regenerate/create
  alternative version, project/collection grouping.

### 6.6 Export
- Platform presets + custom settings, watermark toggle, caption burn-in toggle, output
  validation before download is offered.

### 6.7 Publishing
- OAuth connect flow per platform, encrypted token storage, publish-now or schedule
  where supported, clear capability matrix in UI, audit log of publishing actions.

### 6.8 Billing/Usage
- Configurable plans (admin-editable, not hard-coded), usage metering by processing
  minutes/clips/storage/AI calls, hard-stop or soft-warn behaviour at limits
  (configurable), visible remaining-usage indicators.

### 6.9 Admin
- User management (view/suspend/change role), job monitoring + retry/cancel, AI usage
  and cost dashboards, plan/pricing configuration, storage consumption view, error log
  viewer, audit log viewer, RBAC-gated.

## 7. Non-Functional Requirements

- Responsive UI: desktop, tablet, mobile breakpoints.
- Uploads/processing must not block the browser; user can navigate away and return.
- API endpoints authenticated/authorised; input validated; rate limited where abusable.
- Media pipeline resilient to job failure with retry/backoff and clear failure surfacing
  to both user and admin.
- All secrets server-side only.

## 8. Success Metrics (product-level, not implemented as telemetry in this repo)

- Median time from upload completion to first reviewable clip.
- % of generated clips a user keeps/exports without regenerating.
- % of users who edit AI text vs. publish as-is (signals trust in generation quality).
- Retention/usage-limit conversion from free to paid tier.

## 9. Open Questions / Future Considerations

Documented in `docs/ROADMAP.md` under "Future Improvements" — e.g. GPU-accelerated
rendering, real diarization models, TikTok Content Posting API once approved, richer
multi-track editor, team/workspace collaboration.
