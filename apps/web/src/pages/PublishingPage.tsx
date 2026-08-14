import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "../lib/apiClient";
import type { ApiClip, ApiPlatformCapability, ApiPublishingJob, ApiSocialAccount } from "../types/api";

export function PublishingPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const capabilitiesQuery = useQuery({
    queryKey: ["social-capabilities"],
    queryFn: () => api.get<{ capabilities: ApiPlatformCapability[] }>("/social/capabilities"),
  });
  const accountsQuery = useQuery({
    queryKey: ["social-accounts"],
    queryFn: () => api.get<{ accounts: ApiSocialAccount[] }>("/social/accounts"),
  });
  const clipsQuery = useQuery({
    queryKey: ["clips", "ready"],
    queryFn: () => api.get<{ clips: ApiClip[] }>("/clips?status=ready"),
  });
  const jobsQuery = useQuery({
    queryKey: ["publishing-jobs"],
    queryFn: () => api.get<{ jobs: ApiPublishingJob[] }>("/social/publishing-jobs"),
    refetchInterval: 5000,
  });

  const connectMutation = useMutation({
    mutationFn: (platform: string) => api.post<{ mode: string; authorizeUrl?: string }>(`/social/${platform}/connect`),
    onSuccess: (res) => {
      if (res.mode === "redirect" && res.authorizeUrl) {
        window.location.href = res.authorizeUrl;
      } else {
        queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
      }
    },
  });

  const [selectedClipId, setSelectedClipId] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");

  const selectedClip = clipsQuery.data?.clips.find((c) => c.id === selectedClipId);

  function onSelectClip(id: string) {
    setSelectedClipId(id);
    const clip = clipsQuery.data?.clips.find((c) => c.id === id);
    setTitle(clip?.metadata?.title ?? "");
    setCaption(clip?.metadata?.caption ?? "");
  }

  const publishMutation = useMutation({
    mutationFn: () =>
      api.post("/social/publish", {
        clipId: selectedClipId,
        socialAccountId: selectedAccountId,
        title,
        caption,
        hashtags: selectedClip?.metadata?.hashtags ?? [],
      }),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["publishing-jobs"] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to publish."),
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Publishing</h1>
        <p className="text-sm text-slate-400">Connect platforms and publish your ready clips.</p>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Connected platforms</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {capabilitiesQuery.data?.capabilities.map((cap) => {
            const account = accountsQuery.data?.accounts.find((a) => a.platform === cap.platform);
            return (
              <div key={cap.platform} className="rounded-lg border border-slate-800 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm">{cap.displayName}</span>
                  {cap.supportsDirectPublish ? (
                    <span className="badge bg-emerald-500/15 text-emerald-300">Direct publish</span>
                  ) : (
                    <span className="badge bg-slate-500/15 text-slate-300">Export only</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">{cap.notes}</p>
                {account ? (
                  <p className="mt-2 text-xs text-emerald-400">✓ Connected as {account.displayName}</p>
                ) : (
                  <button
                    onClick={() => connectMutation.mutate(cap.platform.toLowerCase())}
                    className="btn-secondary mt-2 text-xs"
                  >
                    Connect
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="font-semibold">Publish a clip</h2>
        <select value={selectedClipId} onChange={(e) => onSelectClip(e.target.value)} className="input">
          <option value="">Select a ready clip…</option>
          {clipsQuery.data?.clips.map((c) => (
            <option key={c.id} value={c.id}>
              {c.metadata?.title ?? c.id}
            </option>
          ))}
        </select>
        <select value={selectedAccountId} onChange={(e) => setSelectedAccountId(e.target.value)} className="input">
          <option value="">Select a connected account…</option>
          {accountsQuery.data?.accounts
            .filter((a) => a.supportsDirectPublish)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName}
              </option>
            ))}
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="Title" />
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="input min-h-[80px]"
          placeholder="Caption"
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          onClick={() => publishMutation.mutate()}
          disabled={!selectedClipId || !selectedAccountId || publishMutation.isPending}
          className="btn-primary"
        >
          {publishMutation.isPending ? "Publishing..." : "Publish now"}
        </button>
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Publishing history</h2>
        <div className="space-y-2">
          {jobsQuery.data?.jobs.map((job) => (
            <div key={job.id} className="card flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-medium">{job.title}</p>
                <p className="text-xs text-slate-500">{job.socialAccount.displayName}</p>
              </div>
              <div className="text-right text-xs">
                <StatusPill status={job.status} />
                {job.analytics && job.status === "PUBLISHED" && (
                  <p className="mt-1 text-slate-500">
                    👁 {job.analytics.views} · ❤️ {job.analytics.likes} · 💬 {job.analytics.comments}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PUBLISHED: "bg-emerald-500/15 text-emerald-300",
    PUBLISHING: "bg-brand-500/15 text-brand-300",
    SCHEDULED: "bg-amber-500/15 text-amber-300",
    FAILED: "bg-red-500/15 text-red-300",
    DRAFT: "bg-slate-500/15 text-slate-300",
  };
  return <span className={`badge ${colors[status] ?? colors.DRAFT}`}>{status}</span>;
}
