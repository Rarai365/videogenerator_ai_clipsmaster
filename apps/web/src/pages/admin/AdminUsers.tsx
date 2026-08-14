import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/apiClient";

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  isSuspended: boolean;
  createdAt: string;
  subscription?: { plan: { name: string } } | null;
  _count: { videos: number; clips: number };
}

export function AdminUsers() {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const usersQuery = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () => api.get<{ users: AdminUser[] }>(`/admin/users?search=${encodeURIComponent(search)}`),
  });

  const suspendMutation = useMutation({
    mutationFn: ({ id, suspend }: { id: string; suspend: boolean }) =>
      api.patch(`/admin/users/${id}/suspend`, { suspend }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  return (
    <div className="space-y-4">
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by email…"
        className="input max-w-sm"
      />
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-800 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Email</th>
              <th className="p-3">Plan</th>
              <th className="p-3">Videos</th>
              <th className="p-3">Clips</th>
              <th className="p-3">Status</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {usersQuery.data?.users.map((u) => (
              <tr key={u.id} className="border-b border-slate-800/50">
                <td className="p-3">{u.name}</td>
                <td className="p-3 text-slate-400">{u.email}</td>
                <td className="p-3 text-slate-400">{u.subscription?.plan.name ?? "—"}</td>
                <td className="p-3">{u._count.videos}</td>
                <td className="p-3">{u._count.clips}</td>
                <td className="p-3">
                  {u.isSuspended ? (
                    <span className="badge bg-red-500/15 text-red-300">Suspended</span>
                  ) : (
                    <span className="badge bg-emerald-500/15 text-emerald-300">Active</span>
                  )}
                </td>
                <td className="p-3">
                  <button
                    onClick={() => suspendMutation.mutate({ id: u.id, suspend: !u.isSuspended })}
                    className="text-xs text-brand-400 hover:underline"
                  >
                    {u.isSuspended ? "Unsuspend" : "Suspend"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
