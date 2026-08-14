import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/apiClient";

interface ErrorsResponse {
  failedJobs: { id: string; errorMessage?: string | null; updatedAt: string }[];
  failedExports: { id: string; errorMessage?: string | null; createdAt: string }[];
  failedPublishing: { id: string; errorMessage?: string | null; updatedAt: string }[];
}

export function AdminErrors() {
  const query = useQuery({
    queryKey: ["admin-errors"],
    queryFn: () => api.get<ErrorsResponse>("/admin/errors"),
    refetchInterval: 15000,
  });

  const data = query.data;
  if (!data) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <div className="space-y-6">
      <ErrorSection title="Failed processing jobs" items={data.failedJobs.map((j) => ({ id: j.id, message: j.errorMessage, at: j.updatedAt }))} />
      <ErrorSection title="Failed exports" items={data.failedExports.map((e) => ({ id: e.id, message: e.errorMessage, at: e.createdAt }))} />
      <ErrorSection title="Failed publishing jobs" items={data.failedPublishing.map((p) => ({ id: p.id, message: p.errorMessage, at: p.updatedAt }))} />
    </div>
  );
}

function ErrorSection({ title, items }: { title: string; items: { id: string; message?: string | null; at: string }[] }) {
  return (
    <div className="card">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No errors.</p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="rounded-lg border border-red-900/50 bg-red-950/20 p-3 text-sm">
              <p className="text-red-300">{item.message ?? "Unknown error"}</p>
              <p className="mt-1 text-xs text-slate-500">{new Date(item.at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
