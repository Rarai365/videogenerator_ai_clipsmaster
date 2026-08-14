import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KNOWN_CATEGORIES } from "@clipforge/shared";
import { api } from "../lib/apiClient";
import type { ApiClip } from "../types/api";
import { ClipCard } from "../components/ClipCard";

export function ClipLibraryPage() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [minScore, setMinScore] = useState<number>(0);
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [search, setSearch] = useState("");

  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (status) params.set("status", status);
  if (minScore > 0) params.set("minScore", String(minScore));
  if (favoriteOnly) params.set("favoriteOnly", "true");

  const clipsQuery = useQuery({
    queryKey: ["clips", params.toString()],
    queryFn: () => api.get<{ clips: ApiClip[] }>(`/clips?${params.toString()}`),
  });

  const favoriteMutation = useMutation({
    mutationFn: (clipId: string) => api.patch(`/clips/${clipId}/favorite`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["clips"] }),
  });
  const deleteMutation = useMutation({
    mutationFn: (clipId: string) => api.delete(`/clips/${clipId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["clips"] }),
  });

  const clips = useMemo(() => {
    const all = clipsQuery.data?.clips ?? [];
    if (!search) return all;
    return all.filter((c) => c.metadata?.title.toLowerCase().includes(search.toLowerCase()));
  }, [clipsQuery.data, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Clip library</h1>
        <p className="text-sm text-slate-400">{clips.length} clips</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search titles…"
          className="input max-w-xs"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="input max-w-[160px]">
          <option value="">All categories</option>
          {KNOWN_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.replace("_", " ")}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="input max-w-[140px]">
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="rendering">Rendering</option>
          <option value="ready">Ready</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="input max-w-[160px]"
        >
          <option value={0}>Any score</option>
          <option value={50}>50+</option>
          <option value={70}>70+</option>
          <option value={85}>85+</option>
        </select>
        <button
          onClick={() => setFavoriteOnly((v) => !v)}
          className={`rounded-lg border px-3 py-2 text-sm ${
            favoriteOnly ? "border-brand-500 bg-brand-500/15 text-brand-300" : "border-slate-700 text-slate-300"
          }`}
        >
          ⭐ Favorites
        </button>
      </div>

      {clipsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading clips…</p>
      ) : clips.length === 0 ? (
        <div className="card text-center text-sm text-slate-400">No clips match these filters.</div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {clips.map((clip) => (
            <ClipCard
              key={clip.id}
              clip={clip}
              onFavorite={(c) => favoriteMutation.mutate(c.id)}
              onDelete={(c) => {
                if (confirm("Delete this clip? This cannot be undone.")) deleteMutation.mutate(c.id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
