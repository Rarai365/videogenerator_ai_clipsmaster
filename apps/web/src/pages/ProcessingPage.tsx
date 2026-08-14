import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PROCESSING_STAGES } from "@clipforge/shared";
import { api } from "../lib/apiClient";
import type { ApiVideo } from "../types/api";

const STAGE_LABELS: Record<string, string> = {
  queued: "Queued",
  validating: "Validating file",
  extracting_metadata: "Reading metadata",
  extracting_audio: "Extracting audio",
  transcribing: "Transcribing speech",
  detecting_scenes: "Detecting scenes",
  analyzing_content: "Finding interesting moments",
  generating_candidates: "Selecting clip boundaries",
  scoring_clips: "Scoring clips",
  rendering_clips: "Rendering vertical clips",
  generating_captions: "Styling captions",
  generating_metadata: "Writing titles & hashtags",
  generating_thumbnails: "Generating thumbnails",
  validating_output: "Validating output quality",
  completed: "Done",
};

const VISIBLE_STAGES = PROCESSING_STAGES.filter((s) => s !== "failed");

export function ProcessingPage() {
  const { videoId } = useParams();

  const videoQuery = useQuery({
    queryKey: ["video", videoId],
    queryFn: () => api.get<{ video: ApiVideo }>(`/videos/${videoId}`),
    refetchInterval: (query) => {
      const status = query.state.data?.video.status;
      return status === "READY" || status === "FAILED" ? false : 3000;
    },
  });

  const video = videoQuery.data?.video;
  const job = video?.processingJobs?.[0];
  const currentIndex = job ? VISIBLE_STAGES.indexOf(job.currentStage as (typeof VISIBLE_STAGES)[number]) : -1;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Processing your video</h1>
        <p className="text-sm text-slate-400">
          {video?.originalFileName ?? "Loading..."} — feel free to navigate away, we'll keep working in the
          background.
        </p>
      </div>

      {job?.status === "FAILED" && (
        <div className="card border-red-900 bg-red-950/30">
          <p className="font-semibold text-red-300">Processing failed</p>
          <p className="mt-1 text-sm text-red-400">{job.errorMessage}</p>
        </div>
      )}

      <div className="card">
        <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-brand-500 transition-all duration-500"
            style={{ width: `${job?.progressPct ?? 0}%` }}
          />
        </div>
        <ol className="space-y-3">
          {VISIBLE_STAGES.map((stage, i) => {
            const done = currentIndex > i || video?.status === "READY";
            const active = currentIndex === i && video?.status !== "READY";
            return (
              <li key={stage} className="flex items-center gap-3 text-sm">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                    done
                      ? "bg-emerald-500/20 text-emerald-300"
                      : active
                        ? "bg-brand-500/20 text-brand-300 animate-pulse"
                        : "bg-slate-800 text-slate-500"
                  }`}
                >
                  {done ? "✓" : i + 1}
                </span>
                <span className={done || active ? "text-slate-200" : "text-slate-500"}>
                  {STAGE_LABELS[stage] ?? stage}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {video?.status === "READY" && (
        <Link to="/clips" className="btn-primary block w-full text-center">
          View your clips →
        </Link>
      )}
    </div>
  );
}
