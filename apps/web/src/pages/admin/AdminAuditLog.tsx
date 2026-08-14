import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/apiClient";

interface AuditLogEntry {
  id: string;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  createdAt: string;
  user?: { email: string } | null;
}

export function AdminAuditLog() {
  const query = useQuery({
    queryKey: ["admin-audit-log"],
    queryFn: () => api.get<{ logs: AuditLogEntry[] }>("/admin/audit-log"),
  });

  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="border-b border-slate-800 text-left text-xs uppercase text-slate-500">
          <tr>
            <th className="p-3">Time</th>
            <th className="p-3">User</th>
            <th className="p-3">Action</th>
            <th className="p-3">Target</th>
          </tr>
        </thead>
        <tbody>
          {query.data?.logs.map((log) => (
            <tr key={log.id} className="border-b border-slate-800/50">
              <td className="p-3 text-slate-500">{new Date(log.createdAt).toLocaleString()}</td>
              <td className="p-3">{log.user?.email ?? "—"}</td>
              <td className="p-3 font-mono text-xs text-brand-300">{log.action}</td>
              <td className="p-3 text-slate-400">
                {log.targetType ? `${log.targetType}:${log.targetId}` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
