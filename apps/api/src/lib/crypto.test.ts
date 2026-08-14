import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, generateOpaqueToken, sha256Hex } from "./crypto.js";

describe("encryptSecret / decryptSecret", () => {
  it("round-trips a plaintext value", () => {
    const plaintext = "ya29.a0ARoutbook-access-token-example";
    const encrypted = encryptSecret(plaintext);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptSecret(encrypted)).toBe(plaintext);
  });

  it("produces different ciphertext for the same plaintext each time (random IV)", () => {
    const a = encryptSecret("same-value");
    const b = encryptSecret("same-value");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("same-value");
    expect(decryptSecret(b)).toBe("same-value");
  });

  it("fails to decrypt tampered ciphertext (authenticated encryption)", () => {
    const encrypted = encryptSecret("secret-token");
    const tampered = encrypted.slice(0, -4) + "abcd";
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

describe("generateOpaqueToken", () => {
  it("generates tokens of the requested byte length (hex-encoded)", () => {
    const token = generateOpaqueToken(32);
    expect(token).toHaveLength(64);
    expect(token).toMatch(/^[0-9a-f]+$/);
  });

  it("generates unique tokens across calls", () => {
    const a = generateOpaqueToken();
    const b = generateOpaqueToken();
    expect(a).not.toBe(b);
  });
});

describe("sha256Hex", () => {
  it("is deterministic for the same input", () => {
    expect(sha256Hex("hello")).toBe(sha256Hex("hello"));
  });

  it("differs for different inputs", () => {
    expect(sha256Hex("hello")).not.toBe(sha256Hex("world"));
  });
});
