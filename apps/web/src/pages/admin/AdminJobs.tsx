import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/apiClient";

interface AdminJob {
  id: string;
  status: string;
  currentStage: string;
  progressPct: number;
  errorMessage?: string | null;
  createdAt: string;
  video: { id: string; originalFileName: string };
}

export function AdminJobs() {
  const [status, setStatus] = useState("");
  const queryClient = useQueryClient();
  const jobsQuery = useQuery({
    queryKey: ["admin-jobs", status],
    queryFn: () => api.get<{ jobs: AdminJob[] }>(`/admin/jobs${status ? `?status=${status}` : ""}`),
    refetchInterval: 8000,
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => api.post(`/admin/jobs/${id}/retry`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-jobs"] }),
  });

  return (
    <div className="space-y-4">
      <select value={status} onChange={(e) => setStatus(e.target.value)} className="input max-w-[200px]">
        <option value="">All statuses</option>
        <option value="QUEUED">Queued</option>
        <option value="RUNNING">Running</option>
        <option value="COMPLETED">Completed</option>
        <option value="FAILED">Failed</option>
      </select>
      <div className="space-y-2">
        {jobsQuery.data?.jobs.map((job) => (
          <div key={job.id} className="card flex items-center justify-between py-3">
            <div>
              <p className="text-sm font-medium">{job.video.originalFileName}</p>
              <p className="text-xs text-slate-500">
                {job.currentStage} — {job.progressPct}%
                {job.errorMessage && <span className="text-red-400"> — {job.errorMessage}</span>}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="badge bg-slate-800">{job.status}</span>
              {job.status === "FAILED" && (
                <button onClick={() => retryMutation.mutate(job.id)} className="text-xs text-brand-400 hover:underline">
                  Retry
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
