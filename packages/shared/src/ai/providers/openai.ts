import { createReadStream } from "node:fs";
import type { ContentAnalysisProvider, SpeechToTextProvider } from "../types.js";
import type {
  CandidateClip,
  ContentMoment,
  GeneratedClipMetadata,
  SceneCut,
  TranscriptionResult,
  TranscriptSegmentInput,
} from "../../types/domain.js";

const OPENAI_API_BASE = "https://api.openai.com/v1";

function requireApiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error(
      "OPENAI_API_KEY is not set. Set it in your environment or switch STT_PROVIDER / " +
        "CONTENT_ANALYSIS_PROVIDER back to 'mock' for local development.",
    );
  }
  return key;
}

/** Real speech-to-text adapter using OpenAI's Whisper transcription endpoint. */
export class OpenAISpeechToTextProvider implements SpeechToTextProvider {
  readonly name = "openai";

  async transcribe(input: { audioFilePath: string; language?: string }): Promise<TranscriptionResult> {
    const apiKey = requireApiKey();
    const form = new FormData();
    const fileStream = createReadStream(input.audioFilePath);
    form.append("file", fileStream as unknown as Blob, "audio.wav");
    form.append("model", "whisper-1");
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "word");
    if (input.language) form.append("language", input.language);

    const res = await fetch(`${OPENAI_API_BASE}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!res.ok) {
      throw new Error(`OpenAI transcription failed: ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as {
      duration: number;
      language: string;
      words?: { word: string; start: number; end: number }[];
      segments?: { text: string; start: number; end: number }[];
    };

    const words = data.words ?? [];
    const segmentsRaw = data.segments ?? [];
    const segments: TranscriptSegmentInput[] = segmentsRaw.map((seg) => {
      const startMs = Math.round(seg.start * 1000);
      const endMs = Math.round(seg.end * 1000);
      const segmentWords = words
        .filter((w) => w.start * 1000 >= startMs && w.end * 1000 <= endMs + 50)
        .map((w) => ({
          word: w.word,
          startMs: Math.round(w.start * 1000),
          endMs: Math.round(w.end * 1000),
        }));
      return { text: seg.text.trim(), startMs, endMs, words: segmentWords };
    });

    return {
      language: data.language ?? input.language ?? "en",
      durationMs: Math.round((data.duration ?? 0) * 1000),
      segments,
      speakers: [],
    };
  }
}

async function chatCompletion(apiKey: string, systemPrompt: string, userPrompt: string): Promise<string> {
  const res = await fetch(`${OPENAI_API_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_CHAT_MODEL ?? "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI chat completion failed: ${res.status} ${await res.text()}`);
  }
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message.content ?? "{}";
}

const ANALYSIS_SYSTEM_PROMPT = `You are a video content analyst for a short-form clipping tool.
Given a transcript with timestamps, identify moments with potential as standalone short clips.
For each moment, return startMs, endMs, an array of {label, confidence} categories chosen from an
open taxonomy (funny, amazing, informative, educational, motivational, inspirational, emotional,
sad, scenic, surprising, controversial, storytelling, life_advice, reaction, dramatic, interesting,
or a new label if none fit), a short rationale, and the transcript excerpt. Only use categories the
content actually supports - do not force every category onto every video. Respond with strict JSON:
{"moments": [{"startMs": number, "endMs": number, "categories": [{"label": string, "confidence": number}],
"rationale": string, "transcriptExcerpt": string, "hookText": string}]}`;

const METADATA_SYSTEM_PROMPT = `You generate publish-ready metadata for a short-form video clip.
Never fabricate a quote or attribute words to the speaker that are not present in the provided
transcript excerpt. Respond with strict JSON:
{"title": string, "hooks": string[3], "description": string, "caption": string, "hashtags": string[],
"quote": {"text": string, "verifiedInTranscript": boolean} | null, "keywords": string[], "whyItWorks": string}`;

/** Real LLM-backed content analysis adapter using OpenAI chat completions. */
export class OpenAIContentAnalysisProvider implements ContentAnalysisProvider {
  readonly name = "openai";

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
    const content = await chatCompletion(apiKey, ANALYSIS_SYSTEM_PROMPT, userPrompt);
    const parsed = JSON.parse(content) as { moments: ContentMoment[] };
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
    const content = await chatCompletion(apiKey, METADATA_SYSTEM_PROMPT, userPrompt);
    return JSON.parse(content) as GeneratedClipMetadata;
  }
}
