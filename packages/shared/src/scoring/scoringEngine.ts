import type { CandidateClip, ScoreBreakdown, ScoreFactor } from "../types/domain.js";
import { SCORE_FACTORS } from "../types/domain.js";

export interface ScoringInput {
  candidate: CandidateClip;
  transcriptWordCount: number;
  totalTranscriptWordCount: number;
}

export interface ScoreResult {
  overall: number; // 0-100, weighted average of factors
  breakdown: ScoreBreakdown;
  explanation: string;
}

const FACTOR_WEIGHTS: Record<ScoreFactor, number> = {
  hookStrength: 0.16,
  emotionalIntensity: 0.1,
  novelty: 0.1,
  clarity: 0.12,
  storytellingQuality: 0.1,
  visualQuality: 0.06,
  informationDensity: 0.1,
  audienceCuriosity: 0.12,
  pacing: 0.08,
  retentionPotential: 0.06,
};

const HOOK_KEYWORDS = ["never", "here's", "secret", "nobody", "actually", "why", "how", "the one"];
const CURIOSITY_KEYWORDS = ["turns out", "surprising", "unexpected", "what happened next", "the reason"];

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Multi-factor "AI Content Potential Score." Explicitly NOT a virality
 * predictor - it estimates structural/content signal quality from the
 * transcript and candidate metadata, and every factor is exposed to the UI
 * so the score is explainable rather than a black box.
 */
export function scoreCandidateClip(input: ScoringInput): ScoreResult {
  const { candidate } = input;
  const durationSec = (candidate.endMs - candidate.startMs) / 1000;
  const excerpt = candidate.transcriptExcerpt.toLowerCase();

  const hookStrength = clamp(
    50 + HOOK_KEYWORDS.filter((k) => excerpt.startsWith(k) || excerpt.includes(k)).length * 12,
  );

  const emotionalIntensity = clamp(
    40 +
      candidate.categories
        .filter((c) => ["emotional", "sad", "dramatic", "inspirational"].includes(c.label))
        .reduce((acc, c) => acc + c.confidence * 40, 0),
  );

  const novelty = clamp(
    45 + CURIOSITY_KEYWORDS.filter((k) => excerpt.includes(k)).length * 15 + (candidate.categories[0]?.confidence ?? 0) * 20,
  );

  const wordsPerSecond = input.transcriptWordCount / Math.max(durationSec, 1);
  const clarity = clamp(100 - Math.abs(wordsPerSecond - 2.5) * 20);

  const storytellingQuality = clamp(
    40 + (candidate.categories.some((c) => c.label === "storytelling") ? 35 : 0) + Math.min(durationSec / 2, 20),
  );

  // No real visual analysis in the shared scoring layer (that happens in the
  // worker's scene/quality checks); default to a stable, moderate estimate
  // that the worker can override once frame-level signal is available.
  const visualQuality = 60;

  const informationDensity = clamp(
    35 + (candidate.categories.some((c) => ["informative", "educational", "life_advice"].includes(c.label)) ? 35 : 0) + Math.min(wordsPerSecond * 10, 20),
  );

  const audienceCuriosity = clamp(
    45 + CURIOSITY_KEYWORDS.filter((k) => excerpt.includes(k)).length * 12 + (candidate.categories[0]?.confidence ?? 0) * 25,
  );

  const silenceRemovedRatio =
    candidate.silenceRangesRemovedMs.reduce((acc, [s, e]) => acc + (e - s), 0) /
    Math.max(candidate.endMs - candidate.startMs, 1);
  const pacing = clamp(85 - silenceRemovedRatio * 100 + (durationSec >= 25 && durationSec <= 65 ? 10 : -10));

  const retentionPotential = clamp((hookStrength + pacing + clarity) / 3);

  const breakdown: ScoreBreakdown = {
    hookStrength,
    emotionalIntensity,
    novelty,
    clarity,
    storytellingQuality,
    visualQuality,
    informationDensity,
    audienceCuriosity,
    pacing,
    retentionPotential,
  };

  const overall = clamp(
    SCORE_FACTORS.reduce((acc, factor) => acc + breakdown[factor] * FACTOR_WEIGHTS[factor], 0),
  );

  const strongest = SCORE_FACTORS.reduce((best, f) => (breakdown[f] > breakdown[best] ? f : best), SCORE_FACTORS[0]);
  const weakest = SCORE_FACTORS.reduce((worst, f) => (breakdown[f] < breakdown[worst] ? f : worst), SCORE_FACTORS[0]);

  const explanation =
    `This clip scores ${Math.round(overall)}/100 as an AI content potential estimate. ` +
    `Its strongest factor is ${humanizeFactor(strongest)} (${Math.round(breakdown[strongest])}/100); ` +
    `its weakest is ${humanizeFactor(weakest)} (${Math.round(breakdown[weakest])}/100). ` +
    `This score reflects structural and content signals only - it is not a guarantee of views or engagement.`;

  return { overall: Math.round(overall), breakdown, explanation };
}

function humanizeFactor(factor: ScoreFactor): string {
  return factor.replace(/([A-Z])/g, " $1").toLowerCase().trim();
}
