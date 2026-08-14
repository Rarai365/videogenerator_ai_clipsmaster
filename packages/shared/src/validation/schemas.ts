import { z } from "zod";
import { ASPECT_RATIOS, CLIP_DURATIONS } from "../types/domain.js";

// Requires 8+ chars with at least one letter and one number - balanced
// against real-world usability rather than maximal theoretical entropy.
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const registerSchema = z.object({
  email: z.string().email().max(255),
  password: passwordSchema,
  name: z.string().min(1).max(120),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const requestPasswordResetSchema = z.object({
  email: z.string().email().max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: passwordSchema,
});

export const createProjectSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
});

export const initiateVideoUploadSchema = z.object({
  projectId: z.string().uuid().optional(),
  fileName: z.string().min(1).max(255),
  fileSizeBytes: z.number().int().positive(),
  mimeType: z.enum(["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"]),
  targetDurations: z.array(z.number().refine((d) => (CLIP_DURATIONS as readonly number[]).includes(d))).min(1).max(6).default([30, 60]),
});
export type InitiateVideoUploadInput = z.infer<typeof initiateVideoUploadSchema>;

export const completeVideoUploadSchema = z.object({
  videoId: z.string().uuid(),
});

export const updateEditConfigSchema = z.object({
  trimStartMs: z.number().int().min(0).optional(),
  trimEndMs: z.number().int().min(0).optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).optional(),
  cropKeyframes: z
    .array(
      z.object({
        timestampMs: z.number().int().min(0),
        centerX: z.number().min(0).max(1),
        centerY: z.number().min(0).max(1),
      }),
    )
    .optional(),
  captionStyleId: z.string().optional(),
  captionFont: z.string().max(60).optional(),
  captionColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  captionHighlightMode: z.enum(["word", "phrase"]).optional(),
  textOverlays: z
    .array(
      z.object({
        id: z.string(),
        text: z.string().max(200),
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        fontSize: z.number().min(8).max(200),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        startMs: z.number().int().min(0),
        endMs: z.number().int().min(0),
      }),
    )
    .optional(),
  musicTrackId: z.string().nullable().optional(),
  musicVolumePercent: z.number().min(0).max(100).optional(),
  originalAudioVolumePercent: z.number().min(0).max(100).optional(),
  mutedRangesMs: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0)])).optional(),
  title: z.string().max(200).optional(),
  hook: z.string().max(200).optional(),
  description: z.string().max(2000).optional(),
  hashtags: z.array(z.string().max(40)).max(30).optional(),
});
export type UpdateEditConfigInput = z.infer<typeof updateEditConfigSchema>;

export const createExportSchema = z.object({
  clipId: z.string().uuid(),
  preset: z.enum(["instagram_reels", "tiktok", "youtube_shorts", "facebook_reels", "custom"]),
  resolutionWidth: z.number().int().min(240).max(3840).optional(),
  resolutionHeight: z.number().int().min(240).max(3840).optional(),
  fps: z.number().int().min(15).max(60).optional(),
  bitrateKbps: z.number().int().min(500).max(50000).optional(),
  watermark: z.boolean().default(false),
  burnInCaptions: z.boolean().default(true),
});
export type CreateExportInput = z.infer<typeof createExportSchema>;

export const createPublishingJobSchema = z.object({
  clipId: z.string().uuid(),
  socialAccountId: z.string().uuid(),
  title: z.string().max(200),
  caption: z.string().max(2200),
  hashtags: z.array(z.string().max(40)).max(30),
  scheduledAt: z.string().datetime().optional(),
});
export type CreatePublishingJobInput = z.infer<typeof createPublishingJobSchema>;

export const updateSubscriptionPlanSchema = z.object({
  name: z.string().min(1).max(80),
  priceCents: z.number().int().min(0),
  billingInterval: z.enum(["monthly", "yearly"]),
  processingMinutesLimit: z.number().int().min(0),
  clipsLimit: z.number().int().min(0),
  storageLimitBytes: z.number().int().min(0),
  isActive: z.boolean().default(true),
});
export type UpdateSubscriptionPlanInput = z.infer<typeof updateSubscriptionPlanSchema>;

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
