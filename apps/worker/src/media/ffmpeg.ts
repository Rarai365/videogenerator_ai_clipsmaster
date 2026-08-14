import ffmpeg from "fluent-ffmpeg";
import { env } from "../config/env.js";
import type { SceneCut } from "@clipforge/shared";

export interface ProbeResult {
  durationMs: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string | null;
  hasAudio: boolean;
}

export function probeFile(filePath: string): Promise<ProbeResult> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, data) => {
      if (err) return reject(err);
      const videoStream = data.streams.find((s) => s.codec_type === "video");
      const audioStream = data.streams.find((s) => s.codec_type === "audio");
      if (!videoStream) return reject(new Error("No video stream found in uploaded file."));

      const [num, den] = (videoStream.r_frame_rate ?? "30/1").split("/").map(Number);
      const fps = den ? num! / den : num ?? 30;

      resolve({
        durationMs: Math.round(parseFloat(String(data.format.duration ?? "0")) * 1000),
        width: videoStream.width ?? 0,
        height: videoStream.height ?? 0,
        fps,
        videoCodec: videoStream.codec_name ?? "unknown",
        audioCodec: audioStream?.codec_name ?? null,
        hasAudio: Boolean(audioStream),
      });
    });
  });
}

export function extractAudio(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .noVideo()
      .audioChannels(1)
      .audioFrequency(16000)
      .audioCodec("pcm_s16le")
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
}

/** Detects hard scene cuts via ffmpeg's `select` scene-change filter. */
export function detectSceneCuts(inputPath: string, threshold = 0.35): Promise<SceneCut[]> {
  return new Promise((resolve, reject) => {
    const cuts: SceneCut[] = [];
    ffmpeg(inputPath)
      .outputOptions(["-vf", `select='gt(scene,${threshold})',showinfo`, "-f", "null"])
      .output(process.platform === "win32" ? "NUL" : "/dev/null")
      .on("stderr", (line: string) => {
        const match = line.match(/pts_time:([\d.]+).*scene:([\d.]+)/);
        if (match) {
          cuts.push({ timestampMs: Math.round(parseFloat(match[1]!) * 1000), confidence: parseFloat(match[2]!) });
        }
      })
      .on("end", () => resolve(cuts))
      .on("error", reject)
      .run();
  });
}

export interface SilenceRange {
  startMs: number;
  endMs: number;
}

/** Detects silence ranges via ffmpeg's `silencedetect` filter for filler/dead-air trimming. */
export function detectSilence(
  audioPath: string,
  noiseDb = -35,
  minDurationSec = 0.6,
): Promise<SilenceRange[]> {
  return new Promise((resolve, reject) => {
    const ranges: SilenceRange[] = [];
    let pendingStart: number | null = null;

    ffmpeg(audioPath)
      .outputOptions(["-af", `silencedetect=noise=${noiseDb}dB:d=${minDurationSec}`, "-f", "null"])
      .output(process.platform === "win32" ? "NUL" : "/dev/null")
      .on("stderr", (line: string) => {
        const startMatch = line.match(/silence_start:\s*([\d.]+)/);
        const endMatch = line.match(/silence_end:\s*([\d.]+)/);
        if (startMatch) pendingStart = parseFloat(startMatch[1]!) * 1000;
        if (endMatch && pendingStart !== null) {
          ranges.push({ startMs: Math.round(pendingStart), endMs: Math.round(parseFloat(endMatch[1]!) * 1000) });
          pendingStart = null;
        }
      })
      .on("end", () => resolve(ranges))
      .on("error", reject)
      .run();
  });
}

export function generateThumbnail(inputPath: string, atMs: number, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .seekInput(atMs / 1000)
      .frames(1)
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
}

export interface RenderClipOptions {
  sourceVideoPath: string;
  outputPath: string;
  startMs: number;
  endMs: number;
  cropFilter: string; // "crop=W:H:x:y" prebuilt expression
  outputWidth: number;
  outputHeight: number;
  fps: number;
  bitrateKbps: number;
  subtitlesPath?: string;
  musicPath?: string;
  musicVolumePercent: number;
  originalAudioVolumePercent: number;
  mutedRangesMs: [number, number][];
  watermarkText?: string;
}

/** Renders the final clip: trim, reframe, caption burn-in, and audio mixing in one ffmpeg pass. */
export function renderClip(opts: RenderClipOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const durationSec = (opts.endMs - opts.startMs) / 1000;
    const command = ffmpeg(opts.sourceVideoPath)
      .seekInput(opts.startMs / 1000)
      .duration(durationSec);

    const videoFilters: string[] = [
      opts.cropFilter,
      `scale=${opts.outputWidth}:${opts.outputHeight}`,
    ];
    if (opts.subtitlesPath) {
      videoFilters.push(`subtitles=${escapeFilterPath(opts.subtitlesPath)}`);
    }
    if (opts.watermarkText) {
      videoFilters.push(
        `drawtext=text='${opts.watermarkText.replace(/'/g, "")}':fontcolor=white@0.6:fontsize=24:x=w-tw-20:y=h-th-20`,
      );
    }

    const audioFilters: string[] = [];
    const muteExpr = buildMuteVolumeExpr(opts.mutedRangesMs, opts.startMs);
    if (opts.musicPath) {
      command.input(opts.musicPath);
      const originalVol = opts.originalAudioVolumePercent / 100;
      const musicVol = opts.musicVolumePercent / 100;
      audioFilters.push(
        `[0:a]volume=${originalVol}${muteExpr}[orig]`,
        `[1:a]volume=${musicVol},aloop=loop=-1:size=2e9[music]`,
        `[orig][music]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
      );
    } else {
      audioFilters.push(`[0:a]volume=${opts.originalAudioVolumePercent / 100}${muteExpr}[aout]`);
    }

    // Once any `-map` is given for an output, ffmpeg disables automatic
    // stream selection for it entirely - so the video filter chain has to
    // live in the same -filter_complex graph (mapped as [vout]) rather than
    // a separate -vf, or the video stream silently never gets attached to
    // the output (ffmpeg then fails to open the output file).
    const videoFilterChain = `[0:v]${videoFilters.join(",")}[vout]`;

    command
      .complexFilter([videoFilterChain, ...audioFilters], ["vout", "aout"])
      .outputOptions([
        `-b:v`, `${opts.bitrateKbps}k`,
        `-r`, `${opts.fps}`,
        `-pix_fmt`, `yuv420p`,
        ...(env.FFMPEG_HWACCEL ? ["-c:v", env.FFMPEG_HWACCEL] : ["-c:v", "libx264", "-preset", "veryfast"]),
        "-c:a", "aac",
        "-shortest",
      ])
      .output(opts.outputPath)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
}

function buildMuteVolumeExpr(mutedRangesMs: [number, number][], clipStartMs: number): string {
  if (mutedRangesMs.length === 0) return "";
  const enableExpr = mutedRangesMs
    .map(([s, e]) => `between(t,${(s - clipStartMs) / 1000},${(e - clipStartMs) / 1000})`)
    .join("+");
  return `,volume=0:enable='${enableExpr}'`;
}

function escapeFilterPath(path: string): string {
  return `'${path.replace(/'/g, "\\'").replace(/:/g, "\\:")}'`;
}

export interface QualityValidation {
  valid: boolean;
  reason?: string;
}

export async function validateRenderedOutput(filePath: string): Promise<QualityValidation> {
  try {
    const probe = await probeFile(filePath);
    if (probe.durationMs <= 0) return { valid: false, reason: "Output has zero duration." };
    if (probe.width <= 0 || probe.height <= 0) return { valid: false, reason: "Output has no video stream." };
    return { valid: true };
  } catch (err) {
    return { valid: false, reason: err instanceof Error ? err.message : "ffprobe validation failed." };
  }
}
