import { describe, expect, it } from "vitest";
import { buildAssSubtitles, type CaptionWordTiming } from "./captions.js";

function words(count: number): CaptionWordTiming[] {
  return Array.from({ length: count }, (_, i) => ({
    text: `word${i}`,
    startMs: i * 300,
    endMs: (i + 1) * 300,
  }));
}

describe("buildAssSubtitles", () => {
  it("produces a valid ASS header with script info and a style block", () => {
    const ass = buildAssSubtitles(words(5), { font: "Inter", color: "#FFFFFF", highlightMode: "word" }, 1080, 1920);
    expect(ass).toContain("[Script Info]");
    expect(ass).toContain("[V4+ Styles]");
    expect(ass).toContain("[Events]");
    expect(ass).toContain("PlayResX: 1080");
    expect(ass).toContain("PlayResY: 1920");
  });

  it("emits karaoke \\k tags per word in word-highlight mode", () => {
    const ass = buildAssSubtitles(words(4), { font: "Inter", color: "#FFFFFF", highlightMode: "word" }, 1080, 1920);
    expect(ass).toMatch(/\\k\d+/);
  });

  it("does not emit karaoke tags in phrase mode", () => {
    const ass = buildAssSubtitles(words(4), { font: "Inter", color: "#FFFFFF", highlightMode: "phrase" }, 1080, 1920);
    expect(ass).not.toMatch(/\\k\d+/);
  });

  it("groups long word lists into multiple dialogue lines", () => {
    const ass = buildAssSubtitles(words(12), { font: "Inter", color: "#FFFFFF", highlightMode: "phrase" }, 1080, 1920);
    const dialogueLines = ass.split("\n").filter((l) => l.startsWith("Dialogue:"));
    expect(dialogueLines.length).toBeGreaterThan(1);
  });

  it("converts a hex color into the ASS BGR color format", () => {
    const ass = buildAssSubtitles(words(2), { font: "Inter", color: "#FF0000", highlightMode: "word" }, 1080, 1920);
    // #FF0000 (red) -> ASS &H00BBGGRR -> &H000000FF
    expect(ass).toContain("&H000000FF");
  });

  it("escapes literal braces in word text so they can't break ASS override tags", () => {
    const malicious = [{ text: "{\\pos(0,0)}", startMs: 0, endMs: 300 }];
    const ass = buildAssSubtitles(malicious, { font: "Inter", color: "#FFFFFF", highlightMode: "phrase" }, 1080, 1920);
    expect(ass).not.toContain("{\\pos(0,0)}");
  });
});
