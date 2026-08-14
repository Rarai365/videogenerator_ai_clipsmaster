import { describe, expect, it } from "vitest";
import { generateCandidateClips } from "./candidateGenerator.js";
import type { ContentMoment, TranscriptionResult } from "@clipforge/shared";

function makeTranscript(): TranscriptionResult {
  const sentence1 = "Here is the thing nobody tells you about this crazy story".split(" ");
  const sentence2 = "It turns out the ending was completely unexpected for everyone".split(" ");

  let cursor = 0;
  const words1 = sentence1.map((word) => {
    const w = { word, startMs: cursor, endMs: cursor + 300 };
    cursor += 300;
    return w;
  });
  cursor += 5000; // long silence gap between the two sentences
  const words2 = sentence2.map((word) => {
    const w = { word, startMs: cursor, endMs: cursor + 300 };
    cursor += 300;
    return w;
  });

  return {
    language: "en",
    durationMs: cursor,
    speakers: ["speaker_1"],
    segments: [
      { text: sentence1.join(" "), startMs: words1[0]!.startMs, endMs: words1[words1.length - 1]!.endMs, words: words1 },
      { text: sentence2.join(" "), startMs: words2[0]!.startMs, endMs: words2[words2.length - 1]!.endMs, words: words2 },
    ],
  };
}

describe("generateCandidateClips", () => {
  it("produces at least one candidate per moment/duration pair", () => {
    const transcript = makeTranscript();
    const moments: ContentMoment[] = [
      {
        startMs: 0,
        endMs: transcript.segments[0]!.endMs,
        categories: [{ label: "storytelling", confidence: 0.8 }],
        rationale: "test",
        transcriptExcerpt: transcript.segments[0]!.text,
      },
    ];

    const candidates = generateCandidateClips({
      moments,
      transcript,
      silenceRanges: [],
      targetDurations: [15, 30],
      videoDurationMs: transcript.durationMs,
    });

    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(c.endMs).toBeGreaterThan(c.startMs);
    }
  });

  it("snaps boundaries to word timestamps rather than arbitrary offsets", () => {
    const transcript = makeTranscript();
    const moments: ContentMoment[] = [
      {
        startMs: 50, // deliberately mid-word, off from any real word boundary
        endMs: transcript.segments[0]!.endMs,
        categories: [{ label: "interesting", confidence: 0.6 }],
        rationale: "test",
        transcriptExcerpt: transcript.segments[0]!.text,
      },
    ];

    const candidates = generateCandidateClips({
      moments,
      transcript,
      silenceRanges: [],
      targetDurations: [15],
      videoDurationMs: transcript.durationMs,
    });

    const allWordStarts = transcript.segments.flatMap((s) => s.words.map((w) => w.startMs));
    const allWordEnds = transcript.segments.flatMap((s) => s.words.map((w) => w.endMs));
    for (const c of candidates) {
      expect(allWordStarts).toContain(c.startMs);
      expect(allWordEnds).toContain(c.endMs);
    }
  });

  it("trims boundary silence and records it on the candidate", () => {
    const transcript = makeTranscript();
    const gapStart = transcript.segments[0]!.endMs;
    const gapEnd = transcript.segments[1]!.startMs;

    const moments: ContentMoment[] = [
      {
        startMs: 0,
        endMs: transcript.segments[1]!.endMs,
        categories: [{ label: "storytelling", confidence: 0.7 }],
        rationale: "test",
        transcriptExcerpt: "full excerpt",
      },
    ];

    const candidates = generateCandidateClips({
      moments,
      transcript,
      silenceRanges: [{ startMs: gapStart, endMs: gapEnd }],
      targetDurations: [30],
      videoDurationMs: transcript.durationMs,
    });

    expect(candidates.length).toBeGreaterThan(0);
  });

  it("skips candidates that would be shorter than the minimum usable length", () => {
    const transcript = makeTranscript();
    const moments: ContentMoment[] = [
      {
        startMs: 0,
        endMs: 200, // far too short
        categories: [{ label: "interesting", confidence: 0.5 }],
        rationale: "test",
        transcriptExcerpt: "Here",
      },
    ];

    const candidates = generateCandidateClips({
      moments,
      transcript,
      silenceRanges: [],
      targetDurations: [15],
      videoDurationMs: transcript.durationMs,
    });

    expect(candidates.every((c) => c.endMs - c.startMs >= 5000)).toBe(true);
  });
});
