import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { SpeechToTextProvider } from "../types.js";
import type { TranscriptionResult, TranscriptSegmentInput, TranscriptWord } from "../../types/domain.js";

const execFileAsync = promisify(execFile);

// A bank of varied sentence templates so a mock transcript still exercises
// category detection (funny/motivational/emotional/informative/surprising/etc.)
// deterministically without calling any external API. Real deployments should
// set STT_PROVIDER=deepgram or STT_PROVIDER=openai (see ../providers).
const SENTENCE_BANK = [
  "So here's the thing nobody tells you when you're starting out.",
  "I remember the exact moment everything changed for me.",
  "Honestly, that's the funniest thing that happened to me all year.",
  "The data actually surprised us, we did not expect that result at all.",
  "If you take one thing away from this, let it be this idea.",
  "It was a really emotional moment, I almost couldn't finish the story.",
  "Here's a quick way to think about it that most people miss.",
  "Never give up on the thing that scares you the most, that's the lesson.",
  "Turns out the whole plan was wrong from the very beginning.",
  "Let me walk you through exactly how we figured this out.",
  "That view from the top of the mountain was unbelievable.",
  "People love to argue about this, but here's my honest take.",
  "This is the part of the story where things get really interesting.",
  "We were laughing so hard we couldn't even speak for a minute.",
  "It's a small thing, but it completely changed how I see my work.",
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

async function probeDurationMs(audioFilePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      audioFilePath,
    ]);
    const seconds = parseFloat(stdout.trim());
    if (!Number.isNaN(seconds) && seconds > 0) return Math.round(seconds * 1000);
  } catch {
    // ffprobe unavailable or file missing (e.g. unit tests) - fall back below.
  }
  return 180_000;
}

/**
 * Deterministic mock transcription. Produces a plausible, category-diverse
 * transcript synced to the real audio duration (via ffprobe) so the rest of
 * the pipeline (segmentation, scoring, captioning) can run end-to-end without
 * any external STT credentials. Not a substitute for real transcription -
 * text content is synthetic, not derived from actual audio.
 */
export class MockSpeechToTextProvider implements SpeechToTextProvider {
  readonly name = "mock";

  async transcribe(input: { audioFilePath: string; language?: string }): Promise<TranscriptionResult> {
    const durationMs = await probeDurationMs(input.audioFilePath);
    const seed = hashSeed(input.audioFilePath);
    const speakers = ["speaker_1", "speaker_2"];
    const segments: TranscriptSegmentInput[] = [];

    let cursor = 0;
    let sentenceIndex = seed % SENTENCE_BANK.length;
    let speakerToggle = 0;

    while (cursor < durationMs) {
      const sentence = SENTENCE_BANK[sentenceIndex % SENTENCE_BANK.length]!;
      const words = sentence.split(" ");
      const speechMs = Math.min(durationMs - cursor, words.length * 380);
      const pauseMs = 250 + (seed % 5) * 60;
      const speakerId = speakers[speakerToggle % speakers.length]!;

      const wordDurations: TranscriptWord[] = [];
      const perWordMs = speechMs / words.length;
      words.forEach((word, i) => {
        const startMs = cursor + Math.round(i * perWordMs);
        const endMs = cursor + Math.round((i + 1) * perWordMs);
        wordDurations.push({ word, startMs, endMs, speakerId, confidence: 0.92 });
      });

      segments.push({
        text: sentence,
        startMs: cursor,
        endMs: cursor + speechMs,
        speakerId,
        words: wordDurations,
      });

      cursor += speechMs + pauseMs;
      sentenceIndex++;
      if (sentenceIndex % 3 === 0) speakerToggle++;
    }

    return {
      language: input.language ?? "en",
      durationMs,
      segments,
      speakers,
    };
  }
}
