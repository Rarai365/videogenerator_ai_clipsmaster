import type { AIProviderRegistry } from "./types.js";
import { MockSpeechToTextProvider } from "./mock/mockStt.js";
import { MockContentAnalysisProvider } from "./mock/mockContentAnalysis.js";
import { MockMusicProvider } from "./mock/mockMusic.js";
import { MockFaceTrackingProvider } from "./mock/mockFaceTracking.js";
import { OpenAISpeechToTextProvider, OpenAIContentAnalysisProvider } from "./providers/openai.js";
import { AnthropicContentAnalysisProvider } from "./providers/anthropic.js";
import { DeepgramSpeechToTextProvider } from "./providers/deepgram.js";

/**
 * Builds the active AI provider set from environment configuration. Every
 * provider defaults to its mock implementation, so the app runs fully
 * end-to-end with zero external credentials. See docs/AI_PIPELINE.md for the
 * full list of supported env vars.
 */
export function createAIProviderRegistry(env: NodeJS.ProcessEnv = process.env): AIProviderRegistry {
  const sttProvider = (env.STT_PROVIDER ?? "mock").toLowerCase();
  const contentProvider = (env.CONTENT_ANALYSIS_PROVIDER ?? "mock").toLowerCase();

  const stt =
    sttProvider === "openai"
      ? new OpenAISpeechToTextProvider()
      : sttProvider === "deepgram"
        ? new DeepgramSpeechToTextProvider()
        : new MockSpeechToTextProvider();

  const contentAnalysis =
    contentProvider === "openai"
      ? new OpenAIContentAnalysisProvider()
      : contentProvider === "anthropic"
        ? new AnthropicContentAnalysisProvider()
        : new MockContentAnalysisProvider();

  return {
    stt,
    contentAnalysis,
    music: new MockMusicProvider(),
    faceTracking: new MockFaceTrackingProvider(),
  };
}

export * from "./types.js";
export { MockSpeechToTextProvider } from "./mock/mockStt.js";
export { MockContentAnalysisProvider } from "./mock/mockContentAnalysis.js";
export { MockMusicProvider } from "./mock/mockMusic.js";
export { MockFaceTrackingProvider } from "./mock/mockFaceTracking.js";
