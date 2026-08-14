import { Link } from "react-router-dom";
import type { ApiClip } from "../types/api";
import { ScoreBadge, CategoryBadge } from "./ScoreBadge";
import { formatClipDuration } from "../lib/format";

export function ClipCard({
  clip,
  onFavorite,
  onDelete,
}: {
  clip: ApiClip;
  onFavorite?: (clip: ApiClip) => void;
  onDelete?: (clip: ApiClip) => void;
}) {
  return (
    <div className="card flex flex-col gap-3 p-4">
      <div className="relative flex aspect-[9/16] items-center justify-center overflow-hidden rounded-xl bg-slate-800">
        {clip.status === "READY" ? (
          <span className="text-3xl">🎬</span>
        ) : clip.status === "FAILED" ? (
          <span className="text-sm text-red-400">Render failed</span>
        ) : (
          <span className="text-sm text-slate-400">
            {clip.status === "RENDERING" ? "Rendering…" : "Pending"}
          </span>
        )}
        <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-xs">
          {formatClipDuration(clip.startMs, clip.endMs)}
        </span>
        {onFavorite && (
          <button
            onClick={() => onFavorite(clip)}
            className="absolute top-2 right-2 rounded-full bg-black/50 p-1.5 text-sm"
            aria-label="Toggle favorite"
          >
            {clip.isFavorite ? "⭐" : "☆"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {clip.score && <ScoreBadge score={clip.score.overall} />}
        {clip.categories.slice(0, 2).map((c) => (
          <CategoryBadge key={c.label} label={c.label} />
        ))}
      </div>

      <h3 className="line-clamp-2 text-sm font-medium text-slate-100">
        {clip.metadata?.title ?? "Untitled clip"}
      </h3>
      <p className="line-clamp-2 text-xs text-slate-500">{clip.transcriptExcerpt}</p>

      <div className="mt-auto flex gap-2 pt-2">
        <Link to={`/clips/${clip.id}/editor`} className="btn-secondary flex-1 text-center text-xs">
          Edit
        </Link>
        <Link to={`/clips/${clip.id}/export`} className="btn-secondary flex-1 text-center text-xs">
          Export
        </Link>
        {onDelete && (
          <button
            onClick={() => onDelete(clip)}
            className="rounded-lg border border-slate-700 px-2 text-xs text-red-400 hover:bg-red-500/10"
            aria-label="Delete clip"
          >
            🗑
          </button>
        )}
      </div>
    </div>
  );
}
