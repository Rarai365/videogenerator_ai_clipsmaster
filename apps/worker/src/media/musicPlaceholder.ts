import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { env } from "../config/env.js";

const execFileAsync = promisify(execFile);

const NOTE_FREQUENCIES: Record<string, number> = {
  emotional: 220,
  motivational: 330,
  scenic: 262,
  funny: 392,
  informative: 294,
  dramatic: 196,
  sad: 174,
  inspirational: 349,
};

/**
 * The music catalog fixture (see packages/shared/src/ai/mock/mockMusic.ts)
 * references royalty-free-style tracks by id/mood but ships no actual audio
 * files - the app must never bundle copyrighted or even unlicensed third
 * party audio. This synthesises a short mood-appropriate tone as a stand-in
 * so the render/mix pipeline is fully exercisable in local development.
 * Production deployments should point MUSIC_PROVIDER at a real licensed
 * catalog (see docs/AI_PIPELINE.md#music-recommendation) whose previewUrl
 * resolves to real, licensed audio files instead.
 *
 * Invokes the `ffmpeg` binary directly (not via fluent-ffmpeg) because
 * fluent-ffmpeg pre-validates `-f lavfi` against `ffmpeg -formats` output,
 * and modern ffmpeg builds (8.x) only list lavfi under `-devices`, causing
 * fluent-ffmpeg to reject it as "unavailable" even though ffmpeg itself
 * supports it fine.
 */
export async function resolvePlaceholderMusicFile(mood: string, durationSec: number): Promise<string> {
  const cacheDir = path.join(env.TMP_DIR, "music-cache");
  await mkdir(cacheDir, { recursive: true });
  const outputPath = path.join(cacheDir, `${mood}-${Math.ceil(durationSec)}.wav`);

  if (existsSync(outputPath)) return outputPath;

  const freq = NOTE_FREQUENCIES[mood] ?? 261;
  const duration = Math.max(durationSec, 5);
  const fadeOutStart = Math.max(duration - 1, 0);

  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=${freq}:duration=${duration}`,
    "-af",
    `afade=t=in:d=1,afade=t=out:st=${fadeOutStart}:d=1`,
    outputPath,
  ]);

  return outputPath;
}
