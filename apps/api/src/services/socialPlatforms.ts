import { env } from "../config/env.js";

export type SocialPlatformKey = "YOUTUBE" | "INSTAGRAM" | "FACEBOOK" | "TIKTOK";

export interface PlatformCapability {
  platform: SocialPlatformKey;
  displayName: string;
  supportsDirectPublish: boolean;
  supportsScheduling: boolean;
  notes: string;
}

// Honest capability matrix - the UI must never claim publishing works where
// it doesn't. TikTok's Content Posting API requires per-app platform audit
// approval, so direct publish stays off until that's configured; Instagram
// direct publish additionally requires a Business/Creator account connected
// via the Meta Graph API with content-publishing permissions granted.
export const PLATFORM_CAPABILITIES: Record<SocialPlatformKey, PlatformCapability> = {
  YOUTUBE: {
    platform: "YOUTUBE",
    displayName: "YouTube Shorts",
    supportsDirectPublish: true,
    supportsScheduling: true,
    notes: "Publishes via the YouTube Data API v3 (videos.insert).",
  },
  FACEBOOK: {
    platform: "FACEBOOK",
    displayName: "Facebook Reels",
    supportsDirectPublish: true,
    supportsScheduling: false,
    notes: "Publishes via the Meta Graph API to a connected Page.",
  },
  INSTAGRAM: {
    platform: "INSTAGRAM",
    displayName: "Instagram Reels",
    supportsDirectPublish: Boolean(env.META_APP_ID && env.META_APP_SECRET),
    supportsScheduling: false,
    notes:
      "Requires a Business/Creator Instagram account connected via Meta and app review approval for content publishing permissions. Falls back to export/download when not configured.",
  },
  TIKTOK: {
    platform: "TIKTOK",
    displayName: "TikTok",
    supportsDirectPublish: false,
    supportsScheduling: false,
    notes:
      "Direct publishing requires TikTok's Content Posting API audit approval, which is app-specific and cannot be pre-granted here. Export & upload manually instead.",
  },
};

export function getOAuthAuthorizeUrl(platform: SocialPlatformKey, state: string): string | null {
  const redirectUri = `${env.API_PUBLIC_URL}/api/social/${platform.toLowerCase()}/callback`;
  switch (platform) {
    case "YOUTUBE":
      if (!env.GOOGLE_CLIENT_ID) return null;
      return (
        `https://accounts.google.com/o/oauth2/v2/auth?client_id=${env.GOOGLE_CLIENT_ID}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&access_type=offline` +
        `&scope=${encodeURIComponent("https://www.googleapis.com/auth/youtube.upload")}&state=${state}`
      );
    case "FACEBOOK":
    case "INSTAGRAM":
      if (!env.META_APP_ID) return null;
      return (
        `https://www.facebook.com/v19.0/dialog/oauth?client_id=${env.META_APP_ID}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&scope=${encodeURIComponent("pages_show_list,instagram_content_publish,pages_manage_posts")}&state=${state}`
      );
    case "TIKTOK":
      return null; // No direct-publish OAuth flow offered until platform approval is granted.
  }
}
