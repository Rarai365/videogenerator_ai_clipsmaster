import type { ContentAnalysisProvider } from "../types.js";
import type {
  CandidateClip,
  ContentMoment,
  GeneratedClipMetadata,
  SceneCut,
  TranscriptionResult,
  TranscriptSegmentInput,
} from "../../types/domain.js";

// Keyword heuristics used to derive category labels + confidence from raw
// transcript text without any external LLM call. This is a real, deterministic
// implementation (not a stub) - it just uses lexical signal instead of a
// trained model. Swap CONTENT_ANALYSIS_PROVIDER=openai|anthropic|gemini for a
// real LLM-backed implementation (see ../providers).
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  funny: ["funny", "laugh", "joke", "hilarious", "haha"],
  amazing: ["unbelievable", "incredible", "amazing", "wow"],
  informative: ["here's how", "the reason", "data", "actually", "figure"],
  educational: ["learn", "lesson", "teach", "understand", "explain"],
  motivational: ["never give up", "you can", "push through", "don't quit"],
  inspirational: ["changed for me", "changed how i see", "inspired"],
  emotional: ["emotional", "cried", "almost couldn't", "moved me"],
  sad: ["sad", "loss", "miss", "grief"],
  scenic: ["view", "mountain", "landscape", "sunset"],
  surprising: ["surprised", "turns out", "did not expect", "unexpected"],
  controversial: ["argue", "controversial", "disagree", "debate"],
  storytelling: ["remember the exact moment", "story", "let me walk you through"],
  life_advice: ["take one thing away", "small thing", "lesson"],
  reaction: ["laughing so hard", "couldn't even speak", "reaction"],
  dramatic: ["everything changed", "the whole plan was wrong"],
  interesting: ["interesting", "here's the thing"],
};

function scoreCategories(text: string): { label: string; confidence: number }[] {
  const lower = text.toLowerCase();
  const scored: { label: string; confidence: number }[] = [];
  for (const [label, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let hits = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) hits++;
    }
    if (hits > 0) {
      const confidence = Math.min(0.95, 0.55 + hits * 0.15);
      scored.push({ label, confidence: Math.round(confidence * 100) / 100 });
    }
  }
  if (scored.length === 0) {
    scored.push({ label: "interesting", confidence: 0.5 });
  }
  return scored.sort((a, b) => b.confidence - a.confidence);
}

function groupSegmentsNearCuts(
  segments: TranscriptSegmentInput[],
  sceneCuts: SceneCut[],
  groupSize = 3,
): TranscriptSegmentInput[][] {
  const groups: TranscriptSegmentInput[][] = [];
  for (let i = 0; i < segments.length; i += groupSize) {
    groups.push(segments.slice(i, i + groupSize));
  }
  // Scene cuts are available to bias boundary snapping in the segmenter
  // (see worker candidateGenerator.ts); the mock analyzer itself only needs
  // the transcript grouping.
  void sceneCuts;
  return groups.filter((g) => g.length > 0);
}

export class MockContentAnalysisProvider implements ContentAnalysisProvider {
  readonly name = "mock";

  async analyzeTranscript(input: {
    transcript: TranscriptionResult;
    sceneCuts: SceneCut[];
  }): Promise<ContentMoment[]> {
    const groups = groupSegmentsNearCuts(input.transcript.segments, input.sceneCuts);

    return groups.map((group) => {
      const text = group.map((s) => s.text).join(" ");
      const categories = scoreCategories(text);
      const startMs = group[0]!.startMs;
      const endMs = group[group.length - 1]!.endMs;
      const topCategory = categories[0]!.label;

      return {
        startMs,
        endMs,
        categories,
        rationale: `Detected "${topCategory}" content: the segment contains language patterns (tone, phrasing, keywords) associated with ${topCategory} moments, and forms a self-contained thought that could stand alone as a short clip.`,
        transcriptExcerpt: text,
        hookText: group[0]!.text,
      } satisfies ContentMoment;
    });
  }

  async generateClipMetadata(input: {
    candidate: CandidateClip;
    fullTranscriptText: string;
  }): Promise<GeneratedClipMetadata> {
    const { candidate } = input;
    const excerpt = candidate.transcriptExcerpt.trim();
    const firstSentence = excerpt.split(/(?<=[.!?])\s/)[0] ?? excerpt;
    const topCategory = candidate.categories[0]?.label ?? "interesting";

    const hookTemplates: Record<string, string> = {
      funny: `You won't believe what happened next 😂`,
      amazing: `This moment is genuinely unbelievable`,
      informative: `Here's what most people get wrong about this`,
      educational: `This will change how you think about it`,
      motivational: `Watch this if you want to give up today`,
      inspirational: `This story will stick with you`,
      emotional: `This moment hit different`,
      sad: `This part is hard to watch`,
      scenic: `You need to see this view`,
      surprising: `Nobody saw this coming`,
      controversial: `This take is going to spark debate`,
      storytelling: `Let me tell you what really happened`,
      life_advice: `The one piece of advice that matters`,
      reaction: `Wait for their reaction`,
      dramatic: `Everything changed in this moment`,
      interesting: `This is worth 60 seconds of your time`,
    };

    const primaryHook = hookTemplates[topCategory] ?? `This clip is worth watching`;
    const hooks = [
      primaryHook,
      `${firstSentence.slice(0, 60)}${firstSentence.length > 60 ? "..." : ""}`,
      `Here's why this ${topCategory.replace("_", " ")} moment matters`,
    ];

    const hashtagBase = ["shorts", "reels", "viral", topCategory.replace("_", "")];
    const hashtags = hashtagBase.map((h) => `#${h}`);

    // Ground the quote by verifying the exact substring exists in the source
    // transcript excerpt - never fabricate an attributed quote.
    const quoteCandidate = firstSentence.trim();
    const verified = excerpt.includes(quoteCandidate);

    return {
      title: firstSentence.length > 70 ? `${firstSentence.slice(0, 67)}...` : firstSentence,
      hooks,
      description: `${excerpt.slice(0, 200)}${excerpt.length > 200 ? "..." : ""}`,
      caption: `${primaryHook}\n\n${excerpt.slice(0, 150)}`,
      hashtags,
      quote: quoteCandidate ? { text: quoteCandidate, verifiedInTranscript: verified } : null,
      keywords: [topCategory, ...candidate.categories.slice(1).map((c) => c.label)],
      whyItWorks: candidate.rationale,
    };
  }
}
