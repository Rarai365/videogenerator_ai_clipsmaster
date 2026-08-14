# Future Improvements

Honest inventory of what's simplified in this implementation and the
concrete next step for each, so nothing here is a hidden gap.

## AI / ML
- **Real diarization/face-tracking models.** Mocks are deterministic
  heuristics, not trained models. Next step: implement `SpeechToTextProvider`
  against a diarization-capable STT (Deepgram is already wired) and
  `FaceTrackingProvider` against a real CV model/API — both are drop-in
  since the render pipeline already consumes whatever they return.
- **Quote-grounding for real LLM providers.** The mock provider grounds
  quotes by construction; `OpenAIContentAnalysisProvider`/
  `AnthropicContentAnalysisProvider` should verify `quote.text` is an actual
  substring (or near-match) of the transcript before trusting the model's
  self-reported `verifiedInTranscript` flag.
- **Performance-driven re-ranking.** `PublishingAnalytics` + `UsageRecord`
  give the schema for a feedback loop, but candidate ranking doesn't yet
  incorporate a user's historical performance data — the sync worker
  populates the data; a ranking adjustment step would consume it.

## Media processing
- **Mid-clip silence/filler removal.** Currently only boundary silence is
  trimmed; removing non-contiguous interior silence/filler-word ranges needs
  a `select`+`concat` filtergraph (or ffmpeg's `atrim`/`trim` chained
  segments) rather than a single trim.
- **GPU-accelerated encoding.** `FFMPEG_HWACCEL` is a documented hook but
  not exercised by default; validate `h264_nvenc`/`videotoolbox` paths on
  target hardware before enabling in production.
- **Licensed music catalog.** The music recommendation ranking logic is
  real; the audio itself is a synthesized placeholder tone
  (`apps/worker/src/media/musicPlaceholder.ts`) specifically so no
  copyrighted or unlicensed audio ships in this repo. Swap in a real
  `MusicProvider` backed by a licensed/royalty-free API.

## Social platforms
- **OAuth callback handlers.** Authorization URL generation is implemented;
  the `code`-for-token exchange callback endpoints
  (`GET /api/social/:platform/callback`) are the next concrete step (see
  `docs/SOCIAL_INTEGRATIONS.md`).
- **TikTok direct publishing.** Blocked on TikTok's Content Posting API
  audit approval, which is inherently app-specific and can't be pre-granted.

## Editor
- **Richer multi-track editing.** The current editor covers trim, reframe,
  caption style, text/music/volume — not layered overlays, keyframed
  animation, or multi-clip timelines. This was a deliberate scope choice
  (see `docs/PRD.md#3-non-goals`).
- **True WYSIWYG live preview.** The editor previews the last rendered
  output and re-renders on save rather than compositing changes live in the
  browser; a canvas-based live compositor is a larger, separable project.

## Platform
- **Malware scanning hook.** `docs/SECURITY.md` documents where a ClamAV/
  cloud AV adapter would plug into the `validating` pipeline stage; none is
  wired by default.
- **Read replicas / sharding.** Not needed at current scale; the schema's
  indexing (`docs/DATABASE.md`) anticipates the dominant access patterns so
  a read replica can be added later without a redesign.
- **Team/workspace collaboration & multi-seat billing.** Out of scope for
  v1; `Project` already provides single-user grouping that a future
  workspace concept could extend.
- **Automated dependency/vulnerability scanning in CI.** Not yet configured
  (e.g. `pnpm audit`/Dependabot/Snyk in `.github/workflows/ci.yml`).
- **End-to-end browser tests.** Unit tests cover pure logic and API
  integration; a Playwright suite covering the upload → process → edit →
  export journey would close the remaining gap (see `docs/TESTING.md`).
