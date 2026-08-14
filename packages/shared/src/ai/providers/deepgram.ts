import { readFile } from "node:fs/promises";
import type { SpeechToTextProvider } from "../types.js";
import type { TranscriptionResult, TranscriptSegmentInput } from "../../types/domain.js";

function requireApiKey(): string {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key) {
    throw new Error(
      "DEEPGRAM_API_KEY is not set. Set it in your environment or switch STT_PROVIDER " +
        "back to 'mock' for local development.",
    );
  }
  return key;
}

interface DeepgramWord {
  word: string;
  start: number;
  end: number;
  speaker?: number;
  confidence: number;
}

/** Real speech-to-text adapter using Deepgram's prerecorded transcription API with diarization. */
export class DeepgramSpeechToTextProvider implements SpeechToTextProvider {
  readonly name = "deepgram";

  async transcribe(input: { audioFilePath: string; language?: string }): Promise<TranscriptionResult> {
    const apiKey = requireApiKey();
    const audio = await readFile(input.audioFilePath);
    const params = new URLSearchParams({
      model: "nova-2",
      diarize: "true",
      punctuate: "true",
      utterances: "true",
      language: input.language ?? "en",
    });

    const res = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "audio/wav",
      },
      body: audio,
    });
    if (!res.ok) {
      throw new Error(`Deepgram transcription failed: ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as {
      metadata: { duration: number };
      results: {
        utterances?: {
          start: number;
          end: number;
          transcript: string;
          speaker: number;
          words: DeepgramWord[];
        }[];
      };
    };

    const utterances = data.results.utterances ?? [];
    const speakerSet = new Set<string>();
    const segments: TranscriptSegmentInput[] = utterances.map((u) => {
      const speakerId = `speaker_${u.speaker}`;
      speakerSet.add(speakerId);
      return {
        text: u.transcript,
        startMs: Math.round(u.start * 1000),
        endMs: Math.round(u.end * 1000),
        speakerId,
        words: u.words.map((w) => ({
          word: w.word,
          startMs: Math.round(w.start * 1000),
          endMs: Math.round(w.end * 1000),
          speakerId: `speaker_${w.speaker}`,
          confidence: w.confidence,
        })),
      };
    });

    return {
      language: input.language ?? "en",
      durationMs: Math.round((data.metadata?.duration ?? 0) * 1000),
      segments,
      speakers: Array.from(speakerSet),
    };
  }
}
