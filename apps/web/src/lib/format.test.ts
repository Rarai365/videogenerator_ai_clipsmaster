import { describe, expect, it } from "vitest";
import { formatBytes, formatClipDuration, usagePercent } from "./format";

describe("formatClipDuration", () => {
  it("formats a millisecond range as whole seconds", () => {
    expect(formatClipDuration(0, 45_000)).toBe("45s");
  });

  it("rounds to the nearest second", () => {
    expect(formatClipDuration(0, 45_600)).toBe("46s");
  });
});

describe("formatBytes", () => {
  it("shows MB for sub-gigabyte values", () => {
    expect(formatBytes(500 * 1024 * 1024)).toBe("500 MB");
  });

  it("shows GB for values a gigabyte or larger", () => {
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe("2.5 GB");
  });

  it("handles zero", () => {
    expect(formatBytes(0)).toBe("0 GB");
  });
});

describe("usagePercent", () => {
  it("computes a rounded percentage", () => {
    expect(usagePercent(30, 300)).toBe(10);
  });

  it("caps at 100 when usage exceeds the limit", () => {
    expect(usagePercent(500, 300)).toBe(100);
  });

  it("returns 0 for a zero or negative limit instead of dividing by zero", () => {
    expect(usagePercent(10, 0)).toBe(0);
  });
});
