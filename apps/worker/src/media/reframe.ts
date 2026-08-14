import type { CropKeyframe } from "@clipforge/shared";

const ASPECT_RATIOS: Record<string, number> = {
  "9:16": 9 / 16,
  "16:9": 16 / 9,
  "1:1": 1,
  "4:5": 4 / 5,
};

export function computeCropWindow(
  sourceW: number,
  sourceH: number,
  aspectRatio: string,
): { cropW: number; cropH: number } {
  const targetRatio = ASPECT_RATIOS[aspectRatio] ?? 9 / 16;
  const sourceRatio = sourceW / sourceH;

  if (targetRatio < sourceRatio) {
    // Target is narrower than the source (typical horizontal -> vertical
    // reframe): keep full height, take a vertical slice of the width.
    const cropH = sourceH;
    const cropW = Math.round(sourceH * targetRatio) - (Math.round(sourceH * targetRatio) % 2);
    return { cropW: Math.max(2, cropW), cropH };
  }
  const cropW = sourceW;
  const cropH = Math.round(sourceW / targetRatio) - (Math.round(sourceW / targetRatio) % 2);
  return { cropW, cropH: Math.max(2, cropH) };
}

/**
 * Builds ffmpeg `crop` filter x/y expressions that linearly interpolate
 * between face-tracking keyframes over time, producing a smooth "virtual
 * pan" instead of a static center crop. Falls back to a fixed center crop
 * when fewer than 2 keyframes are available.
 */
export function buildCropExpressions(
  keyframes: CropKeyframe[],
  clipStartMs: number,
  sourceW: number,
  sourceH: number,
  cropW: number,
  cropH: number,
): { xExpr: string; yExpr: string } {
  const maxX = sourceW - cropW;
  const maxY = sourceH - cropH;

  if (keyframes.length < 2) {
    const cx = keyframes[0]?.centerX ?? 0.5;
    const cy = keyframes[0]?.centerY ?? 0.42;
    const x = clamp(Math.round(cx * sourceW - cropW / 2), 0, maxX);
    const y = clamp(Math.round(cy * sourceH - cropH / 2), 0, maxY);
    return { xExpr: String(x), yExpr: String(y) };
  }

  // Keyframes are absolute video timestamps; shift to be relative to the
  // trimmed clip's own timeline (seconds), since ffmpeg's `t` variable resets
  // to ~0 at the start of the filtered stream when using input-side seeking.
  const relative = keyframes
    .map((k) => ({
      t: (k.timestampMs - clipStartMs) / 1000,
      x: clamp(Math.round(k.centerX * sourceW - cropW / 2), 0, maxX),
      y: clamp(Math.round(k.centerY * sourceH - cropH / 2), 0, maxY),
    }))
    .sort((a, b) => a.t - b.t);

  const xExpr = buildPiecewiseLinearExpr(relative.map((p) => ({ t: p.t, v: p.x })));
  const yExpr = buildPiecewiseLinearExpr(relative.map((p) => ({ t: p.t, v: p.y })));
  // The generated if(lt(t,...),...,...) expressions contain commas, which
  // ffmpeg's filtergraph parser would otherwise treat as filter-chain
  // separators when this value is embedded inside a larger `-filter_complex`
  // chain (e.g. `crop=...,scale=...`). Escaping them keeps the comma as a
  // literal character within this filter's own parameter.
  return { xExpr: escapeFilterGraphCommas(xExpr), yExpr: escapeFilterGraphCommas(yExpr) };
}

function escapeFilterGraphCommas(expr: string): string {
  return expr.replace(/,/g, "\\,");
}

function buildPiecewiseLinearExpr(points: { t: number; v: number }[]): string {
  if (points.length === 1) return String(points[0]!.v);

  let expr = String(points[points.length - 1]!.v);
  for (let i = points.length - 2; i >= 0; i--) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const span = Math.max(b.t - a.t, 0.001);
    const segment = `(${a.v}+(${b.v}-${a.v})*(t-${a.t.toFixed(3)})/${span.toFixed(3)})`;
    expr = `if(lt(t,${b.t.toFixed(3)}),${segment},${expr})`;
  }
  return expr;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
