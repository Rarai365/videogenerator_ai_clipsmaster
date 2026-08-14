export interface CaptionWordTiming {
  text: string;
  startMs: number;
  endMs: number;
}

export interface CaptionStyleConfig {
  font: string;
  color: string; // hex "#RRGGBB"
  highlightMode: "word" | "phrase";
  fontSize?: number;
}

function hexToAssColor(hex: string): string {
  const clean = hex.replace("#", "");
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  // ASS colors are &HAABBGGRR (alpha, then BGR order).
  return `&H00${b}${g}${r}`;
}

function msToAssTime(ms: number): string {
  const totalCentis = Math.round(ms / 10);
  const centis = totalCentis % 100;
  const totalSeconds = Math.floor(totalCentis / 100);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
}

function groupIntoPhrases(words: CaptionWordTiming[], maxWordsPerLine = 5, gapThresholdMs = 600): CaptionWordTiming[][] {
  const groups: CaptionWordTiming[][] = [];
  let current: CaptionWordTiming[] = [];

  for (const word of words) {
    const prev = current[current.length - 1];
    const startsNewGroup =
      current.length >= maxWordsPerLine || (prev && word.startMs - prev.endMs > gapThresholdMs);
    if (startsNewGroup) {
      groups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

/**
 * Builds an ASS (Advanced SubStation Alpha) subtitle document with either
 * word-by-word karaoke-style highlighting or static phrase captions,
 * synchronised to the provided word-level timings. Burned in via ffmpeg's
 * `subtitles` filter (libass) at render time.
 */
export function buildAssSubtitles(
  words: CaptionWordTiming[],
  style: CaptionStyleConfig,
  videoWidth: number,
  videoHeight: number,
): string {
  const primaryColor = hexToAssColor(style.color);
  const highlightColor = "&H0000D7FF"; // amber highlight for the active word
  const fontSize = style.fontSize ?? Math.round(videoHeight * 0.045);

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${videoWidth}
PlayResY: ${videoHeight}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${style.font},${fontSize},${primaryColor},${highlightColor},&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,1,2,60,60,${Math.round(videoHeight * 0.12)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const groups = groupIntoPhrases(words);
  const lines = groups.map((group) => {
    const start = group[0]!.startMs;
    const end = group[group.length - 1]!.endMs;

    let text: string;
    if (style.highlightMode === "word") {
      text = group
        .map((w) => {
          const durationCentis = Math.max(1, Math.round((w.endMs - w.startMs) / 10));
          return `{\\k${durationCentis}}${escapeAssText(w.text)}`;
        })
        .join(" ");
    } else {
      text = group.map((w) => escapeAssText(w.text)).join(" ");
    }

    return `Dialogue: 0,${msToAssTime(start)},${msToAssTime(end)},Default,,0,0,0,,${text}`;
  });

  return header + lines.join("\n") + "\n";
}

function escapeAssText(text: string): string {
  return text.replace(/{/g, "(").replace(/}/g, ")");
}
