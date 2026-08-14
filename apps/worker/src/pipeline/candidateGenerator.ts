import type {
  CandidateClip,
  ClipDuration,
  ContentMoment,
  TranscriptionResult,
  TranscriptWord,
} from "@clipforge/shared";
import type { SilenceRange } from "../media/ffmpeg.js";

function flattenWords(transcript: TranscriptionResult): TranscriptWord[] {
  return transcript.segments.flatMap((s) => s.words);
}

function snapStartToWord(words: TranscriptWord[], targetMs: number): number {
  const candidate = words.find((w) => w.startMs >= targetMs - 300);
  return candidate ? candidate.startMs : targetMs;
}

function snapEndToWord(words: TranscriptWord[], targetMs: number): number {
  let best = targetMs;
  for (const w of words) {
    if (w.endMs <= targetMs + 300) best = w.endMs;
    else break;
  }
  return best;
}

function trimBoundarySilence(
  startMs: number,
  endMs: number,
  silenceRanges: SilenceRange[],
): { startMs: number; endMs: number; trimmed: [number, number][] } {
  let s = startMs;
  let e = endMs;
  const trimmed: [number, number][] = [];

  const leading = silenceRanges.find((r) => Math.abs(r.startMs - s) < 250 && r.endMs - r.startMs > 400);
  if (leading) {
    trimmed.push([leading.startMs, leading.endMs]);
    s = leading.endMs;
  }
  const trailing = silenceRanges.find((r) => Math.abs(r.endMs - e) < 250 && r.endMs - r.startMs > 400);
  if (trailing) {
    trimmed.push([trailing.startMs, trailing.endMs]);
    e = trailing.startMs;
  }
  return { startMs: s, endMs: e, trimmed };
}

function excerptForRange(words: TranscriptWord[], startMs: number, endMs: number): string {
  return words
    .filter((w) => w.startMs >= startMs && w.endMs <= endMs)
    .map((w) => w.word)
    .join(" ");
}

/**
 * Merges LLM-proposed content moments with scene-cut/silence boundary hints
 * to produce concrete candidate clips at each configured target duration.
 * Boundaries snap to word timestamps so clips never start/end mid-word, and
 * leading/trailing silence is trimmed to tighten the hook.
 */
export function generateCandidateClips(input: {
  moments: ContentMoment[];
  transcript: TranscriptionResult;
  silenceRanges: SilenceRange[];
  targetDurations: ClipDuration[];
  videoDurationMs: number;
}): CandidateClip[] {
  const words = flattenWords(input.transcript);
  const candidates: CandidateClip[] = [];

  for (const moment of input.moments) {
    for (const targetDuration of input.targetDurations) {
      const targetMs = targetDuration * 1000;
      const rawStart = moment.startMs;
      let rawEnd = Math.min(moment.startMs + targetMs, input.videoDurationMs);

      // If the moment itself is shorter than the target duration, extend
      // forward to include more surrounding context (body + resolution)
      // rather than padding with dead air.
      if (rawEnd - rawStart < targetMs * 0.6) {
        rawEnd = Math.min(rawStart + targetMs, input.videoDurationMs);
      }

      const snappedStart = snapStartToWord(words, rawStart);
      const snappedEnd = snapEndToWord(words, rawEnd);
      if (snappedEnd - snappedStart < 5000) continue; // too short to be a usable clip

      const { startMs, endMs, trimmed } = trimBoundarySilence(snappedStart, snappedEnd, input.silenceRanges);
      if (endMs - startMs < 5000) continue;

      candidates.push({
        startMs,
        endMs,
        targetDuration,
        categories: moment.categories,
        rationale: moment.rationale,
        transcriptExcerpt: excerptForRange(words, startMs, endMs) || moment.transcriptExcerpt,
        silenceRangesRemovedMs: trimmed,
      });
    }
  }

  return dedupeOverlapping(candidates);
}

// Avoid presenting near-duplicate candidates (same moment at two durations
// that snapped to nearly the same boundaries) - keep the longer one.
function dedupeOverlapping(candidates: CandidateClip[]): CandidateClip[] {
  const sorted = [...candidates].sort((a, b) => a.startMs - b.startMs);
  const kept: CandidateClip[] = [];

  for (const c of sorted) {
    const overlapsExisting = kept.find(
      (k) => Math.abs(k.startMs - c.startMs) < 2000 && Math.abs(k.endMs - c.endMs) < 2000,
    );
    if (!overlapsExisting) {
      kept.push(c);
    } else if (c.endMs - c.startMs > overlapsExisting.endMs - overlapsExisting.startMs) {
      kept[kept.indexOf(overlapsExisting)] = c;
    }
  }
  return kept;
}
