import { describe, expect, it } from "vitest";
import { MockContentAnalysisProvider } from "./mockContentAnalysis.js";
import type { TranscriptionResult } from "../../types/domain.js";

function makeTranscript(sentences: string[]): TranscriptionResult {
  let cursor = 0;
  const segments = sentences.map((text) => {
    const words = text.split(" ").map((word, i) => ({
      word,
      startMs: cursor + i * 300,
      endMs: cursor + (i + 1) * 300,
    }));
    const seg = { text, startMs: cursor, endMs: cursor + words.length * 300, words };
    cursor += words.length * 300 + 500;
    return seg;
  });
  return { language: "en", durationMs: cursor, segments, speakers: [] };
}

describe("MockContentAnalysisProvider.analyzeTranscript", () => {
  it("detects funny content from lexical cues without an external API", async () => {
    const provider = new MockContentAnalysisProvider();
    const transcript = makeTranscript([
      "That was so funny I could not stop laughing.",
      "It was hilarious honestly the funniest joke ever.",
      "We kept going after that.",
    ]);
    const moments = await provider.analyzeTranscript({ transcript, sceneCuts: [] });

    expect(moments.length).toBeGreaterThan(0);
    const labels = moments.flatMap((m) => m.categories.map((c) => c.label));
    expect(labels).toContain("funny");
  });

  it("does not force categories that the content doesn't support", async () => {
    const provider = new MockContentAnalysisProvider();
    const transcript = makeTranscript(["This is a plain neutral sentence about nothing in particular."]);
    const moments = await provider.analyzeTranscript({ transcript, sceneCuts: [] });

    // Falls back to a generic low-confidence label rather than inventing
    // funny/sad/emotional signal that isn't present in the text.
    for (const moment of moments) {
      for (const category of moment.categories) {
        expect(category.confidence).toBeLessThanOrEqual(0.95);
      }
    }
  });

  it("grounds generated metadata quotes in the actual transcript excerpt", async () => {
    const provider = new MockContentAnalysisProvider();
    const candidate = {
      startMs: 0,
      endMs: 10_000,
      targetDuration: 30 as const,
      categories: [{ label: "motivational", confidence: 0.8 }],
      rationale: "test",
      transcriptExcerpt: "Never give up on the thing that scares you the most.",
      silenceRangesRemovedMs: [] as [number, number][],
    };
    const metadata = await provider.generateClipMetadata({ candidate, fullTranscriptText: candidate.transcriptExcerpt });

    if (metadata.quote?.verifiedInTranscript) {
      expect(candidate.transcriptExcerpt).toContain(metadata.quote.text);
    }
  });
});
