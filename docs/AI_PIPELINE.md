# AI Processing Pipeline

## Provider abstraction

All AI capabilities are defined as interfaces in
`packages/shared/src/ai/types.ts`:

```ts
SpeechToTextProvider.transcribe({ audioFilePath, language? }) -> TranscriptionResult
ContentAnalysisProvider.analyzeTranscript({ transcript, sceneCuts }) -> ContentMoment[]
ContentAnalysisProvider.generateClipMetadata({ candidate, fullTranscriptText }) -> GeneratedClipMetadata
MusicProvider.recommend({ categories, mood?, pacing, durationMs }) -> MusicRecommendation[]
FaceTrackingProvider.detectFaces({ videoFilePath, startMs, endMs, sampleFps }) -> FaceBox[]
```

`packages/shared/src/ai/registry.ts` builds the active provider set from env
vars (`STT_PROVIDER`, `CONTENT_ANALYSIS_PROVIDER`), defaulting every provider
to its mock implementation. `apps/worker` is the only consumer of this
registry — the API server never calls AI providers directly.

### Implemented providers

| Interface | Mock (default) | Real |
|---|---|---|
| STT | Deterministic synthetic transcript synced to real audio duration via `ffprobe` (`ai/mock/mockStt.ts`) | OpenAI Whisper (`ai/providers/openai.ts`), Deepgram Nova-2 with diarization (`ai/providers/deepgram.ts`) |
| Content analysis | Keyword/lexical heuristic categorization + templated metadata generation, fully deterministic (`ai/mock/mockContentAnalysis.ts`) | OpenAI chat completions, Anthropic Messages API (JSON-mode prompts in `ai/providers/`) |
| Music | Local royalty-free-style catalog fixture ranked by mood (`ai/mock/mockMusic.ts`) | Pluggable — implement `MusicProvider` against a licensed catalog API |
| Face tracking | Deterministic centered-subject heuristic with gentle drift (`ai/mock/mockFaceTracking.ts`) | Pluggable — implement `FaceTrackingProvider` against a real CV model/API |

Adding a new provider: implement the interface, register it in
`createAIProviderRegistry`, and gate it behind a new env var value. No
application code outside `packages/shared/src/ai` needs to change.

## Category taxonomy

`KNOWN_CATEGORIES` in `packages/shared/src/types/domain.ts` lists the
"known" set used for badge styling in the UI: `funny`, `amazing`,
`informative`, `educational`, `motivational`, `inspirational`, `emotional`,
`sad`, `scenic`, `surprising`, `controversial`, `storytelling`,
`life_advice`, `reaction`, `dramatic`, `interesting`. This list is **not** a
hard constraint on the AI — `ContentAnalysisProvider.analyzeTranscript` can
return any label string; unknown labels render with a generic badge. A
single video can produce clips across many categories, and a single clip can
carry multiple category labels with independent confidence scores. Nothing
forces every video to produce every category.

## Pipeline stages

Implemented in `apps/worker/src/workers/videoProcessingWorker.ts`, persisted
stage-by-stage via `apps/worker/src/pipeline/progress.ts` so the frontend can
poll `GET /api/videos/:id` for live progress:

1. **validating** — download the original, sanity-check it's readable.
2. **extracting_metadata** — `ffprobe` duration/resolution/fps/codecs; enforces the plan's max duration.
3. **extracting_audio** — mono 16kHz WAV via `ffmpeg`.
4. **transcribing** — `SpeechToTextProvider.transcribe`.
5. **detecting_scenes** — `ffmpeg` scene-change filter + `silencedetect` for boundary hints.
6. **analyzing_content** — `ContentAnalysisProvider.analyzeTranscript` → `ContentMoment[]`.
7. **generating_candidates** — `apps/worker/src/pipeline/candidateGenerator.ts` merges moments with word/scene/silence boundaries into concrete `CandidateClip[]` at each requested target duration (15/30/45/60/90/180s), snapping to word timestamps and trimming boundary silence.
8. **scoring_clips** — `packages/shared/src/scoring/scoringEngine.ts` (see below).
9. **rendering_clips** — for each candidate: metadata generation, music recommendation, face-tracking-derived crop keyframes, then `apps/worker/src/pipeline/clipRenderer.ts` runs the FFmpeg render (see `docs/VIDEO_PROCESSING.md`).
10–13. **generating_captions / generating_metadata / generating_thumbnails / validating_output** — reported as pipeline milestones (the underlying work for captions/metadata/thumbnails happens per-clip during rendering; this stage sequence keeps the progress UI aligned with the spec'd stage list while the implementation batches the per-clip work for efficiency).
14. **completed** — video flips to `READY`; usage is recorded (processing minutes, clips generated).

## Scoring: the AI Content Potential Score

`packages/shared/src/scoring/scoringEngine.ts` computes ten factors (each
0–100): hook strength, emotional intensity, novelty, clarity, storytelling
quality, visual quality, information density, audience curiosity, pacing,
retention potential — each from concrete, inspectable signals (keyword
matches, words-per-second, category confidence, silence ratio, duration).
The overall score is a weighted average, and every response includes a
plain-language `explanation` string that always frames the result as an
estimate, never a guarantee. The UI (`ScoreBadge` component) labels this
"AI Content Potential Score" everywhere — the app never claims to predict
actual views or virality.

## Grounded quote/hook generation

`GeneratedClipMetadata.quote.verifiedInTranscript` is computed by checking
whether the generated quote string is an exact substring of the clip's
transcript excerpt. The editor and clip cards can use this flag to warn users
if a quote wasn't verifiable — the mock provider always grounds quotes by
construction; real LLM providers should perform the same substring check
(or a fuzzier normalized-text check) before setting this flag `true`.

## Music recommendation

`MusicProvider.recommend` returns tracks with `mood`, `tempoBpm`,
`intensity`, and a `suggestedVolumePercent` tuned to the clip's pacing. The
mock catalog is a **local fixture with no bundled audio** — see
`apps/worker/src/media/musicPlaceholder.ts`, which synthesizes a short
mood-appropriate sine tone via FFmpeg purely so the mix pipeline is
exercisable locally. Production deployments must point at a real
licensed/royalty-free catalog (implement `MusicProvider` and update
`previewUrl` to resolve to actual licensed audio) — ClipForge never embeds
copyrighted audio.
