import { describe, expect, it } from "vitest";
import { registerSchema, loginSchema, updateEditConfigSchema, createExportSchema } from "./schemas.js";

describe("registerSchema", () => {
  it("accepts a valid registration payload", () => {
    const result = registerSchema.safeParse({ email: "a@b.com", password: "Password1", name: "A" });
    expect(result.success).toBe(true);
  });

  it("rejects a password without a number", () => {
    const result = registerSchema.safeParse({ email: "a@b.com", password: "PasswordOnly", name: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects a password shorter than 8 characters", () => {
    const result = registerSchema.safeParse({ email: "a@b.com", password: "Pw1", name: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = registerSchema.safeParse({ email: "not-an-email", password: "Password1", name: "A" });
    expect(result.success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("requires both email and password", () => {
    expect(loginSchema.safeParse({ email: "a@b.com" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success).toBe(true);
  });
});

describe("updateEditConfigSchema", () => {
  it("accepts a partial update", () => {
    const result = updateEditConfigSchema.safeParse({ musicVolumePercent: 40 });
    expect(result.success).toBe(true);
  });

  it("rejects an out-of-range volume", () => {
    const result = updateEditConfigSchema.safeParse({ musicVolumePercent: 150 });
    expect(result.success).toBe(false);
  });

  it("rejects a malformed hex color", () => {
    const result = updateEditConfigSchema.safeParse({ captionColor: "not-a-color" });
    expect(result.success).toBe(false);
  });
});

describe("createExportSchema", () => {
  it("requires a known preset", () => {
    const result = createExportSchema.safeParse({ clipId: "550e8400-e29b-41d4-a716-446655440000", preset: "unknown" });
    expect(result.success).toBe(false);
  });

  it("defaults watermark and burnInCaptions", () => {
    const result = createExportSchema.parse({
      clipId: "550e8400-e29b-41d4-a716-446655440000",
      preset: "tiktok",
    });
    expect(result.watermark).toBe(false);
    expect(result.burnInCaptions).toBe(true);
  });
});
