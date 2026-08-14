import type {
  CandidateClip,
  ContentMoment,
  FaceBox,
  GeneratedClipMetadata,
  MusicRecommendation,
  SceneCut,
  TranscriptionResult,
} from "../types/domain.js";

/** Speech-to-text provider abstraction. Implementations: mock, Deepgram, OpenAI Whisper. */
export interface SpeechToTextProvider {
  readonly name: string;
  transcribe(input: { audioFilePath: string; language?: string }): Promise<TranscriptionResult>;
}

/** LLM-backed transcript/content analysis. Implementations: mock, OpenAI, Anthropic, Gemini. */
export interface ContentAnalysisProvider {
  readonly name: string;

  /** Segments transcript into semantic beats and proposes clip-worthy moments. */
  analyzeTranscript(input: {
    transcript: TranscriptionResult;
    sceneCuts: SceneCut[];
  }): Promise<ContentMoment[]>;

  /** Generates title/hooks/description/caption/hashtags/quote for a candidate clip. */
  generateClipMetadata(input: {
    candidate: CandidateClip;
    fullTranscriptText: string;
  }): Promise<GeneratedClipMetadata>;
}

/** Music recommendation provider. Implementations: mock catalog, licensed API. */
export interface MusicProvider {
  readonly name: string;
  recommend(input: {
    categories: string[];
    mood?: string;
    pacing: "slow" | "medium" | "fast";
    durationMs: number;
  }): Promise<MusicRecommendation[]>;
}

/** Face/subject tracking for intelligent vertical reframing. */
export interface FaceTrackingProvider {
  readonly name: string;
  detectFaces(input: {
    videoFilePath: string;
    startMs: number;
    endMs: number;
    sampleFps: number;
  }): Promise<FaceBox[]>;
}

export interface AIProviderRegistry {
  stt: SpeechToTextProvider;
  contentAnalysis: ContentAnalysisProvider;
  music: MusicProvider;
  faceTracking: FaceTrackingProvider;
}
