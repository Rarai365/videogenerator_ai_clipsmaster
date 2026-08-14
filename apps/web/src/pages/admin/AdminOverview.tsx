import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/apiClient";

interface Overview {
  userCount: number;
  videoCount: number;
  clipCount: number;
  failedJobCount: number;
  totalStorageBytes: number;
  queues: Record<string, Record<string, number>>;
}

export function AdminOverview() {
  const query = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => api.get<Overview>("/admin/usage/overview"),
    refetchInterval: 10000,
  });

  const data = query.data;
  if (!data) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={data.userCount} />
        <Stat label="Videos" value={data.videoCount} />
        <Stat label="Clips" value={data.clipCount} />
        <Stat label="Failed jobs" value={data.failedJobCount} highlight={data.failedJobCount > 0} />
      </div>
      <div className="card">
        <h2 className="mb-3 font-semibold">Queue status</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries(data.queues).map(([queueName, counts]) => (
            <div key={queueName}>
              <p className="mb-1 text-sm font-medium text-slate-300">{queueName}</p>
              <div className="flex flex-wrap gap-2 text-xs text-slate-400">
                {Object.entries(counts).map(([state, count]) => (
                  <span key={state} className="badge bg-slate-800">
                    {state}: {count}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="card">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${highlight ? "text-red-400" : "text-slate-100"}`}>{value}</p>
    </div>
  );
}
