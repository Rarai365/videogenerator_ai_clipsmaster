import type { ContentAnalysisProvider } from "../types.js";
import type {
  CandidateClip,
  ContentMoment,
  GeneratedClipMetadata,
  SceneCut,
  TranscriptionResult,
} from "../../types/domain.js";

const ANTHROPIC_API_BASE = "https://api.anthropic.com/v1";

function requireApiKey(): string {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Set it in your environment or switch " +
        "CONTENT_ANALYSIS_PROVIDER back to 'mock' for local development.",
    );
  }
  return key;
}

async function messagesCreate(apiKey: string, system: string, userPrompt: string): Promise<string> {
  const res = await fetch(`${ANTHROPIC_API_BASE}/messages`, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5",
      max_tokens: 2048,
      system,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Anthropic request failed: ${res.status} ${await res.text()}`);
  }
  const data = (await res.json()) as { content: { type: string; text: string }[] };
  const textBlock = data.content.find((c) => c.type === "text");
  return textBlock?.text ?? "{}";
}

function extractJson(text: string): string {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  return fenced ? fenced[1]!.trim() : text.trim();
}

const ANALYSIS_SYSTEM_PROMPT = `You are a video content analyst for a short-form clipping tool.
Identify moments in the transcript with potential as standalone short clips. Use an open
category taxonomy - only assign categories the content genuinely supports. Respond with ONLY
strict JSON (no prose): {"moments": [{"startMs": number, "endMs": number,
"categories": [{"label": string, "confidence": number}], "rationale": string,
"transcriptExcerpt": string, "hookText": string}]}`;

const METADATA_SYSTEM_PROMPT = `You generate publish-ready metadata for a short-form clip.
Never fabricate a quote not present in the transcript excerpt. Respond with ONLY strict JSON:
{"title": string, "hooks": string[3], "description": string, "caption": string,
"hashtags": string[], "quote": {"text": string, "verifiedInTranscript": boolean} | null,
"keywords": string[], "whyItWorks": string}`;

/** Real LLM-backed content analysis adapter using Anthropic's Messages API. */
export class AnthropicContentAnalysisProvider implements ContentAnalysisProvider {
  readonly name = "anthropic";

  async analyzeTranscript(input: {
    transcript: TranscriptionResult;
    sceneCuts: SceneCut[];
  }): Promise<ContentMoment[]> {
    const apiKey = requireApiKey();
    const transcriptText = input.transcript.segments
      .map((s) => `[${s.startMs}-${s.endMs}] ${s.text}`)
      .join("\n");
    const userPrompt = `Transcript:\n${transcriptText}\n\nScene cuts (ms): ${input.sceneCuts
      .map((c) => c.timestampMs)
      .join(", ")}`;
    const raw = await messagesCreate(apiKey, ANALYSIS_SYSTEM_PROMPT, userPrompt);
    const parsed = JSON.parse(extractJson(raw)) as { moments: ContentMoment[] };
    return parsed.moments ?? [];
  }

  async generateClipMetadata(input: {
    candidate: CandidateClip;
    fullTranscriptText: string;
  }): Promise<GeneratedClipMetadata> {
    const apiKey = requireApiKey();
    const userPrompt = `Clip transcript excerpt:\n${input.candidate.transcriptExcerpt}\n\nDetected categories: ${input.candidate.categories
      .map((c) => c.label)
      .join(", ")}\n\nRationale: ${input.candidate.rationale}`;
    const raw = await messagesCreate(apiKey, METADATA_SYSTEM_PROMPT, userPrompt);
    return JSON.parse(extractJson(raw)) as GeneratedClipMetadata;
  }
}
