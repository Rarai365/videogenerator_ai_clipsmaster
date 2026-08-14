import { describe, expect, it } from "vitest";
import { buildCropExpressions, computeCropWindow } from "./reframe.js";

describe("computeCropWindow", () => {
  it("takes a narrow vertical slice of a landscape source for 9:16 output", () => {
    const { cropW, cropH } = computeCropWindow(1920, 1080, "9:16");
    expect(cropH).toBe(1080); // full height retained
    expect(cropW).toBeLessThan(1920);
    expect(Math.abs(cropW / cropH - 9 / 16)).toBeLessThan(0.01);
  });

  it("returns even dimensions (required by most video codecs)", () => {
    const { cropW, cropH } = computeCropWindow(1920, 1080, "9:16");
    expect(cropW % 2).toBe(0);
    expect(cropH % 2).toBe(0);
  });

  it("keeps full height and narrows width for a square target on a wide source", () => {
    const { cropW, cropH } = computeCropWindow(1920, 1080, "1:1");
    expect(cropH).toBe(1080);
    expect(cropW).toBe(1080);
  });
});

describe("buildCropExpressions", () => {
  it("returns a static crop position when fewer than 2 keyframes are given", () => {
    const { xExpr, yExpr } = buildCropExpressions(
      [{ timestampMs: 1000, centerX: 0.5, centerY: 0.5 }],
      0,
      1920,
      1080,
      608,
      1080,
    );
    expect(Number.isFinite(Number(xExpr))).toBe(true);
    expect(Number.isFinite(Number(yExpr))).toBe(true);
  });

  it("builds a piecewise expression that references ffmpeg's t variable when multiple keyframes are given", () => {
    const { xExpr } = buildCropExpressions(
      [
        { timestampMs: 0, centerX: 0.3, centerY: 0.5 },
        { timestampMs: 2000, centerX: 0.7, centerY: 0.5 },
      ],
      0,
      1920,
      1080,
      608,
      1080,
    );
    expect(xExpr).toContain("t");
    expect(xExpr).toContain("if(");
  });

  it("shifts keyframe timestamps relative to the clip's own trimmed start", () => {
    const clipStartMs = 10_000;
    const { xExpr } = buildCropExpressions(
      [
        { timestampMs: 10_000, centerX: 0.3, centerY: 0.5 },
        { timestampMs: 12_000, centerX: 0.7, centerY: 0.5 },
      ],
      clipStartMs,
      1920,
      1080,
      608,
      1080,
    );
    // Relative timestamps (0, 2) should appear, not the absolute ones (10, 12).
    expect(xExpr).toContain("2.000");
    expect(xExpr).not.toContain("12.000");
  });

  it("clamps crop position within the source frame bounds", () => {
    const { xExpr, yExpr } = buildCropExpressions(
      [{ timestampMs: 0, centerX: 0.0, centerY: 1.0 }],
      0,
      1920,
      1080,
      608,
      1080,
    );
    expect(Number(xExpr)).toBeGreaterThanOrEqual(0);
    expect(Number(yExpr)).toBeGreaterThanOrEqual(0);
    expect(Number(yExpr)).toBeLessThanOrEqual(0); // cropH === sourceH, so maxY is 0
  });
});
