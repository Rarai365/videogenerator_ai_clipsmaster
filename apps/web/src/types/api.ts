export interface ApiVideo {
  id: string;
  originalFileName: string;
  status: "UPLOADING" | "UPLOADED" | "PROCESSING" | "READY" | "FAILED";
  createdAt: string;
  metadata?: { durationMs: number; width: number; height: number } | null;
  processingJobs?: ApiProcessingJob[];
}

export interface ApiProcessingJob {
  id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  currentStage: string;
  progressPct: number;
  errorMessage?: string | null;
  events?: { stage: string; message: string; progressPct: number; createdAt: string }[];
}

export interface ApiClipScore {
  overall: number;
  hookStrength: number;
  emotionalIntensity: number;
  novelty: number;
  clarity: number;
  storytellingQuality: number;
  visualQuality: number;
  informationDensity: number;
  audienceCuriosity: number;
  pacing: number;
  retentionPotential: number;
  explanation: string;
}

export interface ApiClipMetadata {
  title: string;
  hooks: string[];
  description: string;
  caption: string;
  hashtags: string[];
  quoteText?: string | null;
  quoteVerified: boolean;
  keywords: string[];
  whyItWorks: string;
}

export interface ApiClipCategory {
  label: string;
  confidence: number;
}

export interface ApiMusicRec {
  trackId: string;
  title: string;
  artist: string;
  mood: string;
  tempoBpm: number;
  intensity: string;
  suggestedVolumePercent: number;
  previewUrl: string;
  licensingSource: string;
}

export interface ApiEditConfig {
  trimStartMs: number;
  trimEndMs: number;
  aspectRatio: string;
  captionStyleId: string;
  captionFont: string;
  captionColor: string;
  captionHighlightMode: string;
  musicTrackId?: string | null;
  musicVolumePercent: number;
  originalAudioVolumePercent: number;
}

export interface ApiClip {
  id: string;
  videoId: string;
  startMs: number;
  endMs: number;
  targetDurationSec: number;
  status: "PENDING" | "RENDERING" | "READY" | "FAILED";
  isFavorite: boolean;
  rationale: string;
  transcriptExcerpt: string;
  createdAt: string;
  score?: ApiClipScore | null;
  categories: ApiClipCategory[];
  metadata?: ApiClipMetadata | null;
  musicRecs?: ApiMusicRec[];
  editConfig?: ApiEditConfig | null;
}

export interface ApiSubscriptionPlan {
  key: string;
  name: string;
  priceCents: number;
  billingInterval: string;
  processingMinutesLimit: number;
  clipsLimit: number;
  storageLimitBytes: string | number;
  isActive: boolean;
}

export interface ApiUsage {
  processingMinutesUsed: number;
  clipsGeneratedUsed: number;
  storageBytesUsed: number;
}

export interface ApiSocialAccount {
  id: string;
  platform: "YOUTUBE" | "INSTAGRAM" | "FACEBOOK" | "TIKTOK";
  displayName: string;
  connectedAt: string;
  supportsDirectPublish: boolean;
}

export interface ApiPlatformCapability {
  platform: string;
  displayName: string;
  supportsDirectPublish: boolean;
  supportsScheduling: boolean;
  notes: string;
}

export interface ApiPublishingJob {
  id: string;
  clipId: string;
  title: string;
  caption: string;
  status: "DRAFT" | "SCHEDULED" | "PUBLISHING" | "PUBLISHED" | "FAILED";
  scheduledAt?: string | null;
  publishedAt?: string | null;
  externalPostId?: string | null;
  errorMessage?: string | null;
  socialAccount: ApiSocialAccount;
  analytics?: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    watchTimeSeconds: number;
    engagementRate: number;
  } | null;
}

export interface ApiExport {
  id: string;
  clipId: string;
  preset: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  resolutionWidth: number;
  resolutionHeight: number;
  createdAt: string;
}
