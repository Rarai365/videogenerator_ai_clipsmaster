# Video Processing Pipeline

All media operations run through `fluent-ffmpeg` wrapping the system
`ffmpeg`/`ffprobe` binaries. Core helpers live in `apps/worker/src/media/`.

## Core operations (`media/ffmpeg.ts`)

- `probeFile` — duration, resolution, fps, codecs via `ffprobe`.
- `extractAudio` — mono 16kHz PCM WAV for STT.
- `detectSceneCuts` — `select='gt(scene,0.35)',showinfo` filter, parses
  `pts_time`/`scene` from stderr to produce candidate boundary hints.
- `detectSilence` — `silencedetect=noise=-35dB:d=0.6` filter, parses
  `silence_start`/`silence_end` pairs.
- `generateThumbnail` — single-frame extraction at a given timestamp.
- `renderClip` — the main render: trim (input-side `-ss`/`-t`), crop/reframe,
  optional subtitle burn-in, optional watermark `drawtext`, audio mix
  (original + music with per-range muting), H.264/AAC encode.
- `validateRenderedOutput` — re-probes the output to confirm non-zero
  duration and a valid video stream before a clip is marked `READY`.

## Vertical reframing (`media/reframe.ts`)

1. `computeCropWindow(sourceW, sourceH, aspectRatio)` computes the crop
   window that fills the target aspect ratio from the source (e.g. for a
   1920×1080 source targeting 9:16, it keeps the full height and takes a
   608px-wide vertical slice).
2. `buildCropExpressions(keyframes, clipStartMs, ...)` turns face-tracking
   keyframes into an FFmpeg `crop=w:h:x:y` filter where `x`/`y` are
   **piecewise-linear expressions in `t`** (ffmpeg's per-frame timestamp
   variable) — this produces a smooth virtual "pan" that follows the subject
   instead of a jump-cut or static center crop. With 0–1 keyframes it falls
   back to a fixed centered crop.
3. Face-tracking keyframes come from `FaceTrackingProvider.detectFaces`
   (mock or real CV model, see `docs/AI_PIPELINE.md`) and are stored on the
   clip's `EditConfig.cropKeyframes`, so a user's manual override (dragging
   the crop in the editor) simply replaces that JSON array before
   re-rendering.

## Captions (`media/captions.ts`)

Word-level caption timing (`CaptionSet` → `CaptionWord`) is converted into an
**ASS (Advanced SubStation Alpha)** subtitle document:

- Words are grouped into on-screen phrases (max 5 words, or a new group on a
  >600ms gap).
- **Word highlight mode** uses ASS karaoke tags (`{\kNN}`) per word, which
  `libass` renders as sequential highlighting — this is what FFmpeg's
  `subtitles` filter burns in.
- **Phrase mode** renders the group as static text with no karaoke tags.
- Style (font, size, primary/highlight color, outline) comes from the clip's
  `EditConfig` (`captionFont`, `captionColor`, `captionStyleId`).
- User-authored word text is escaped to prevent ASS override-tag injection
  (`{...}` sequences are neutralized) before being embedded in the subtitle
  file.

The `.ass` file is burned in via `ffmpeg`'s `subtitles=<path>` video filter
during the main render pass.

## Audio mixing

`renderClip` builds a `complexFilter` graph:

- Original audio: `volume=<originalAudioVolumePercent/100>` with a
  `enable='between(t,s1,e1)+between(t,s2,e2)...'` gate (volume 0) for each
  user-defined muted range.
- Music (if selected): `volume=<musicVolumePercent/100>` with `aloop` so a
  short track loops to cover the full clip duration.
- `amix=inputs=2:duration=first:dropout_transition=2` blends the two into a
  single output stream.

## Rendering pipeline entry points

- `apps/worker/src/pipeline/clipRenderer.ts` — `renderClipById(clipId,
  sourceVideoLocalPath)` is the single function that (re)renders a clip from
  its current `EditConfig`/`CaptionSet`. It's called both by the initial
  pipeline (once per generated candidate) and by the standalone
  `clip-rendering` queue for regenerate/duplicate/manual re-render.
- `apps/worker/src/workers/exportWorker.ts` — takes an already-rendered clip
  and re-transcodes it to the requested export preset's
  resolution/fps/bitrate, optionally adding a watermark. Export always
  reflects the clip's current rendered state (including whatever caption
  style is baked in); see `docs/FUTURE_IMPROVEMENTS.md` for the documented
  simplification here (a separate no-captions master isn't kept).

## Design simplifications (documented, not hidden)

- **Silence removal** is applied at clip **boundaries** (trimming
  leading/trailing silence when snapping to word timestamps) but does not
  perform mid-clip jump-cuts across non-contiguous silence — that would
  require a `select`+`concat` filtergraph per removed segment. Interior
  long-silence ranges are still detected and factored into the pacing score.
  See `docs/FUTURE_IMPROVEMENTS.md`.
- **Face tracking** uses a deterministic heuristic by default (no bundled ML
  model) — the interface is real and the render pipeline genuinely consumes
  whatever keyframes it returns, so swapping in a real CV model is a
  drop-in change.
