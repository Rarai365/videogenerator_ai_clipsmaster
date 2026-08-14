export interface PublishInput {
  accessToken: string;
  videoDownloadUrl: string;
  title: string;
  caption: string;
  hashtags: string[];
}

export interface PublishResult {
  externalPostId: string;
}

export interface SocialPublishAdapter {
  readonly name: string;
  publish(input: PublishInput): Promise<PublishResult>;
}

/** Used whenever the connected account is a local/mock connection (no real OAuth token). */
export class MockPublishAdapter implements SocialPublishAdapter {
  readonly name = "mock";

  async publish(input: PublishInput): Promise<PublishResult> {
    // Simulates network latency so the UI's "Publishing..." state is visible.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    void input;
    return { externalPostId: `mock-post-${Date.now()}` };
  }
}

/** Real adapter for YouTube Shorts via the YouTube Data API v3 resumable upload flow. */
export class YouTubePublishAdapter implements SocialPublishAdapter {
  readonly name = "youtube";

  async publish(input: PublishInput): Promise<PublishResult> {
    const videoRes = await fetch(input.videoDownloadUrl);
    const videoBuffer = Buffer.from(await videoRes.arrayBuffer());

    const initRes = await fetch(
      "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.accessToken}`,
          "Content-Type": "application/json",
          "X-Upload-Content-Type": "video/mp4",
        },
        body: JSON.stringify({
          snippet: {
            title: input.title.slice(0, 100),
            description: `${input.caption}\n\n${input.hashtags.join(" ")}`,
          },
          status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
        }),
      },
    );
    if (!initRes.ok) throw new Error(`YouTube upload session init failed: ${initRes.status}`);
    const uploadUrl = initRes.headers.get("location");
    if (!uploadUrl) throw new Error("YouTube did not return a resumable upload URL.");

    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4" },
      body: videoBuffer,
    });
    if (!uploadRes.ok) throw new Error(`YouTube video upload failed: ${uploadRes.status}`);
    const data = (await uploadRes.json()) as { id: string };
    return { externalPostId: data.id };
  }
}

/** Real adapter for Facebook/Instagram Reels via the Meta Graph API. */
export class MetaPublishAdapter implements SocialPublishAdapter {
  readonly name = "meta";
  constructor(private pageOrIgUserId: string) {}

  async publish(input: PublishInput): Promise<PublishResult> {
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${this.pageOrIgUserId}/video_reels`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_token: input.accessToken,
          video_url: input.videoDownloadUrl,
          upload_phase: "start",
          description: `${input.title}\n\n${input.caption}\n\n${input.hashtags.join(" ")}`,
        }),
      },
    );
    if (!res.ok) throw new Error(`Meta Graph API publish failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { id?: string; video_id?: string };
    return { externalPostId: data.video_id ?? data.id ?? "unknown" };
  }
}
