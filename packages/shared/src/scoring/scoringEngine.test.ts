import { describe, expect, it } from "vitest";
import { scoreCandidateClip } from "./scoringEngine.js";
import type { CandidateClip } from "../types/domain.js";

function makeCandidate(overrides: Partial<CandidateClip> = {}): CandidateClip {
  return {
    startMs: 0,
    endMs: 45_000,
    targetDuration: 45,
    categories: [{ label: "informative", confidence: 0.8 }],
    rationale: "test rationale",
    transcriptExcerpt:
      "Here's the thing nobody tells you about this. Turns out the data actually surprised us.",
    silenceRangesRemovedMs: [],
    ...overrides,
  };
}

describe("scoreCandidateClip", () => {
  it("returns an overall score within 0-100 and a full factor breakdown", () => {
    const result = scoreCandidateClip({
      candidate: makeCandidate(),
      transcriptWordCount: 18,
      totalTranscriptWordCount: 500,
    });

    expect(result.overall).toBeGreaterThanOrEqual(0);
    expect(result.overall).toBeLessThanOrEqual(100);
    expect(Object.keys(result.breakdown)).toEqual(
      expect.arrayContaining([
        "hookStrength",
        "emotionalIntensity",
        "novelty",
        "clarity",
        "storytellingQuality",
        "visualQuality",
        "informationDensity",
        "audienceCuriosity",
        "pacing",
        "retentionPotential",
      ]),
    );
  });

  it("rewards hook-keyword openings with a higher hookStrength than a flat statement", () => {
    const withHook = scoreCandidateClip({
      candidate: makeCandidate({ transcriptExcerpt: "Here's the secret nobody tells you about this." }),
      transcriptWordCount: 9,
      totalTranscriptWordCount: 500,
    });
    const withoutHook = scoreCandidateClip({
      candidate: makeCandidate({ transcriptExcerpt: "The weather today is fine and unremarkable." }),
      transcriptWordCount: 8,
      totalTranscriptWordCount: 500,
    });

    expect(withHook.breakdown.hookStrength).toBeGreaterThan(withoutHook.breakdown.hookStrength);
  });

  it("penalizes pacing when a large fraction of the clip is silence", () => {
    const heavySilence = scoreCandidateClip({
      candidate: makeCandidate({
        endMs: 60_000,
        silenceRangesRemovedMs: [[10_000, 40_000]], // 30s of a 60s clip
      }),
      transcriptWordCount: 20,
      totalTranscriptWordCount: 500,
    });
    const noSilence = scoreCandidateClip({
      candidate: makeCandidate({ endMs: 60_000, silenceRangesRemovedMs: [] }),
      transcriptWordCount: 20,
      totalTranscriptWordCount: 500,
    });

    expect(heavySilence.breakdown.pacing).toBeLessThan(noSilence.breakdown.pacing);
  });

  it("includes a human-readable, non-guarantee explanation", () => {
    const result = scoreCandidateClip({
      candidate: makeCandidate(),
      transcriptWordCount: 18,
      totalTranscriptWordCount: 500,
    });
    expect(result.explanation).toContain(String(result.overall));
    expect(result.explanation.toLowerCase()).toContain("not a guarantee");
  });
});
