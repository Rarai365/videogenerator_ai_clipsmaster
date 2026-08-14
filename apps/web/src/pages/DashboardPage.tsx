import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/apiClient";
import type { ApiClip, ApiVideo, ApiUsage, ApiSubscriptionPlan } from "../types/api";
import { ClipCard } from "../components/ClipCard";
import { useAuth } from "../context/AuthContext";
import { usagePercent } from "../lib/format";

export function DashboardPage() {
  const { user } = useAuth();
  const videosQuery = useQuery({
    queryKey: ["videos"],
    queryFn: () => api.get<{ videos: ApiVideo[] }>("/videos"),
  });
  const clipsQuery = useQuery({
    queryKey: ["clips", "recent"],
    queryFn: () => api.get<{ clips: ApiClip[] }>("/clips"),
  });
  const subscriptionQuery = useQuery({
    queryKey: ["subscription"],
    queryFn: () => api.get<{ plan: ApiSubscriptionPlan; usage: ApiUsage }>("/subscription"),
  });

  const videos = videosQuery.data?.videos ?? [];
  const clips = (clipsQuery.data?.clips ?? []).slice(0, 8);
  const processingVideos = videos.filter((v) => v.status === "PROCESSING" || v.status === "UPLOADING");

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold">Welcome back, {user?.name?.split(" ")[0]}</h1>
          <p className="text-sm text-slate-400">Here's what's happening with your clips.</p>
        </div>
        <Link to="/upload" className="btn-primary">
          + Upload video
        </Link>
      </div>

      {subscriptionQuery.data && (
        <div className="grid gap-4 sm:grid-cols-3">
          <UsageStat
            label="Processing minutes"
            used={subscriptionQuery.data.usage.processingMinutesUsed}
            limit={subscriptionQuery.data.plan.processingMinutesLimit}
          />
          <UsageStat
            label="Clips generated"
            used={subscriptionQuery.data.usage.clipsGeneratedUsed}
            limit={subscriptionQuery.data.plan.clipsLimit}
          />
          <div className="card">
            <p className="text-xs uppercase tracking-wide text-slate-500">Current plan</p>
            <p className="mt-1 text-lg font-semibold text-slate-100">{subscriptionQuery.data.plan.name}</p>
            <Link to="/subscription" className="mt-2 inline-block text-xs text-brand-400 hover:text-brand-300">
              Manage plan →
            </Link>
          </div>
        </div>
      )}

      {processingVideos.length > 0 && (
        <div className="card">
          <h2 className="mb-3 font-semibold">Currently processing</h2>
          <div className="space-y-2">
            {processingVideos.map((v) => (
              <Link
                key={v.id}
                to={`/videos/${v.id}/processing`}
                className="flex items-center justify-between rounded-lg border border-slate-800 px-3 py-2 text-sm hover:bg-slate-800/50"
              >
                <span className="truncate">{v.originalFileName}</span>
                <span className="text-xs text-brand-400">
                  {v.processingJobs?.[0]?.progressPct ?? 0}% — view progress →
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Recent clips</h2>
          <Link to="/clips" className="text-sm text-brand-400 hover:text-brand-300">
            View all →
          </Link>
        </div>
        {clips.length === 0 ? (
          <div className="card text-center text-sm text-slate-400">
            No clips yet. <Link to="/upload" className="text-brand-400">Upload a video</Link> to get started.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {clips.map((clip) => (
              <ClipCard key={clip.id} clip={clip} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function UsageStat({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = usagePercent(used, limit);
  return (
    <div className="card">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">
        {used} <span className="text-sm font-normal text-slate-500">/ {limit}</span>
      </p>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full ${pct > 90 ? "bg-red-500" : "bg-brand-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
