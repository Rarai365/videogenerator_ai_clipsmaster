import type { MusicProvider } from "../types.js";
import type { MusicRecommendation } from "../../types/domain.js";

// Local royalty-free-style catalog fixture. In production, point
// MUSIC_PROVIDER at a licensed catalog API adapter implementing the same
// MusicProvider interface - the app never embeds copyrighted audio itself.
const CATALOG: Omit<MusicRecommendation, "suggestedVolumePercent">[] = [
  { trackId: "rf-001", title: "Late Night Focus", artist: "Ambient Collective", mood: "emotional", tempoBpm: 72, intensity: "low", previewUrl: "/music/rf-001.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-002", title: "Rise Up", artist: "Studio Instrumentals", mood: "motivational", tempoBpm: 128, intensity: "high", previewUrl: "/music/rf-002.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-003", title: "Golden Hour", artist: "Field Notes", mood: "scenic", tempoBpm: 90, intensity: "medium", previewUrl: "/music/rf-003.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-004", title: "Quirky Steps", artist: "Studio Instrumentals", mood: "funny", tempoBpm: 110, intensity: "medium", previewUrl: "/music/rf-004.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-005", title: "Bright Curiosity", artist: "Field Notes", mood: "informative", tempoBpm: 100, intensity: "low", previewUrl: "/music/rf-005.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-006", title: "Tension Rising", artist: "Ambient Collective", mood: "dramatic", tempoBpm: 118, intensity: "high", previewUrl: "/music/rf-006.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-007", title: "Soft Reflection", artist: "Ambient Collective", mood: "sad", tempoBpm: 64, intensity: "low", previewUrl: "/music/rf-007.mp3", licensingSource: "royalty_free" },
  { trackId: "rf-008", title: "Open Road", artist: "Field Notes", mood: "inspirational", tempoBpm: 122, intensity: "medium", previewUrl: "/music/rf-008.mp3", licensingSource: "royalty_free" },
];

const CATEGORY_TO_MOOD: Record<string, string> = {
  funny: "funny",
  amazing: "inspirational",
  informative: "informative",
  educational: "informative",
  motivational: "motivational",
  inspirational: "inspirational",
  emotional: "emotional",
  sad: "sad",
  scenic: "scenic",
  surprising: "dramatic",
  controversial: "dramatic",
  storytelling: "emotional",
  life_advice: "informative",
  reaction: "funny",
  dramatic: "dramatic",
  interesting: "informative",
};

export class MockMusicProvider implements MusicProvider {
  readonly name = "mock";

  async recommend(input: {
    categories: string[];
    mood?: string;
    pacing: "slow" | "medium" | "fast";
    durationMs: number;
  }): Promise<MusicRecommendation[]> {
    const targetMood =
      input.mood ?? CATEGORY_TO_MOOD[input.categories[0] ?? "interesting"] ?? "informative";

    const ranked = [...CATALOG].sort((a, b) => {
      const aMatch = a.mood === targetMood ? 1 : 0;
      const bMatch = b.mood === targetMood ? 1 : 0;
      return bMatch - aMatch;
    });

    const volumeByPacing = { slow: 18, medium: 25, fast: 32 } as const;

    return ranked.slice(0, 3).map((track) => ({
      ...track,
      suggestedVolumePercent: volumeByPacing[input.pacing],
    }));
  }
}
