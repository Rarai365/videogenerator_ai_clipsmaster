import { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/apiClient";
import type { ApiClip, ApiExport } from "../types/api";

const PRESETS = [
  { id: "instagram_reels", label: "Instagram Reels", spec: "1080×1920, 30fps, 8 Mbps" },
  { id: "tiktok", label: "TikTok", spec: "1080×1920, 30fps, 8 Mbps" },
  { id: "youtube_shorts", label: "YouTube Shorts", spec: "1080×1920, 30fps, 10 Mbps" },
  { id: "facebook_reels", label: "Facebook Reels", spec: "1080×1920, 30fps, 8 Mbps" },
  { id: "custom", label: "Custom", spec: "Configure your own settings" },
];

export function ExportPage() {
  const { clipId } = useParams();
  const queryClient = useQueryClient();
  const [preset, setPreset] = useState("instagram_reels");
  const [watermark, setWatermark] = useState(false);
  const [burnInCaptions, setBurnInCaptions] = useState(true);

  const clipQuery = useQuery({
    queryKey: ["clip", clipId],
    queryFn: () => api.get<{ clip: ApiClip }>(`/clips/${clipId}`),
  });
  const exportsQuery = useQuery({
    queryKey: ["exports", clipId],
    queryFn: () => api.get<{ exports: ApiExport[] }>("/exports"),
    select: (data) => data.exports.filter((e) => e.clipId === clipId),
    refetchInterval: 4000,
  });

  const createExport = useMutation({
    mutationFn: () => api.post("/exports", { clipId, preset, watermark, burnInCaptions }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["exports", clipId] }),
  });

  const clip = clipQuery.data?.clip;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Export clip</h1>
        <p className="text-sm text-slate-400">{clip?.metadata?.title}</p>
      </div>

      {clip && clip.status !== "READY" && (
        <div className="card border-amber-900 bg-amber-950/20 text-sm text-amber-300">
          This clip is still rendering. You can configure export settings now and start once it's ready.
        </div>
      )}

      <div className="card">
        <h2 className="mb-3 text-sm font-semibold">Platform preset</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPreset(p.id)}
              className={`rounded-lg border p-3 text-left text-sm ${
                preset === p.id ? "border-brand-500 bg-brand-500/10" : "border-slate-700"
              }`}
            >
              <div className="font-medium text-slate-100">{p.label}</div>
              <div className="text-xs text-slate-500">{p.spec}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card space-y-3">
        <label className="flex items-center justify-between text-sm">
          <span>Burn in captions</span>
          <input type="checkbox" checked={burnInCaptions} onChange={(e) => setBurnInCaptions(e.target.checked)} />
        </label>
        <label className="flex items-center justify-between text-sm">
          <span>Add watermark</span>
          <input type="checkbox" checked={watermark} onChange={(e) => setWatermark(e.target.checked)} />
        </label>
      </div>

      <button
        onClick={() => createExport.mutate()}
        disabled={createExport.isPending || clip?.status !== "READY"}
        className="btn-primary w-full"
      >
        {createExport.isPending ? "Starting export..." : "Start export"}
      </button>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-300">Export history</h2>
        {(exportsQuery.data ?? []).map((e) => (
          <ExportRow key={e.id} exportRecord={e} />
        ))}
      </div>
    </div>
  );
}

function ExportRow({ exportRecord }: { exportRecord: ApiExport }) {
  const detailQuery = useQuery({
    queryKey: ["export-detail", exportRecord.id],
    queryFn: () => api.get<{ export: ApiExport; downloadUrl: string | null }>(`/exports/${exportRecord.id}`),
    enabled: exportRecord.status === "COMPLETED",
  });

  return (
    <div className="card flex items-center justify-between py-3">
      <div>
        <p className="text-sm font-medium">{exportRecord.preset.replace("_", " ")}</p>
        <p className="text-xs text-slate-500">{new Date(exportRecord.createdAt).toLocaleString()}</p>
      </div>
      {exportRecord.status === "COMPLETED" && detailQuery.data?.downloadUrl ? (
        <a href={detailQuery.data.downloadUrl} className="btn-secondary text-xs" target="_blank" rel="noreferrer">
          Download
        </a>
      ) : exportRecord.status === "FAILED" ? (
        <span className="text-xs text-red-400">Failed</span>
      ) : (
        <span className="text-xs text-slate-400">Processing…</span>
      )}
    </div>
  );
}
