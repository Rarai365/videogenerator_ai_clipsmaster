import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiClientError } from "../lib/apiClient";
import { useAuth } from "../context/AuthContext";
import type { ApiSocialAccount } from "../types/api";

export function SettingsPage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["social-accounts"],
    queryFn: () => api.get<{ accounts: ApiSocialAccount[] }>("/social/accounts"),
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/social/accounts/${id}`),
    onSuccess: () => accountsQuery.refetch(),
  });

  const changePasswordMutation = useMutation({
    mutationFn: () => api.patch("/auth/change-password", { currentPassword, newPassword }),
    onSuccess: () => {
      setPasswordMessage("Password updated successfully.");
      setPasswordError(null);
      setCurrentPassword("");
      setNewPassword("");
    },
    onError: (err) => {
      setPasswordError(err instanceof ApiClientError ? err.message : "Failed to update password.");
      setPasswordMessage(null);
    },
  });

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    changePasswordMutation.mutate();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Account settings</h1>

      <div className="card">
        <h2 className="mb-3 font-semibold">Profile</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Name</p>
            <p>{user?.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Email</p>
            <p>{user?.email}</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Change password</h2>
        <form onSubmit={handlePasswordSubmit} className="space-y-3">
          <input
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="input"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="input"
          />
          {passwordError && <p className="text-sm text-red-400">{passwordError}</p>}
          {passwordMessage && <p className="text-sm text-emerald-400">{passwordMessage}</p>}
          <button type="submit" disabled={changePasswordMutation.isPending} className="btn-primary">
            {changePasswordMutation.isPending ? "Updating..." : "Update password"}
          </button>
        </form>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Connected social accounts</h2>
        {accountsQuery.data?.accounts.length === 0 ? (
          <p className="text-sm text-slate-400">
            No accounts connected yet. Connect one from the{" "}
            <a href="/publish" className="text-brand-400">
              Publishing
            </a>{" "}
            page.
          </p>
        ) : (
          <div className="space-y-2">
            {accountsQuery.data?.accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-800 p-3 text-sm">
                <span>
                  {a.displayName} <span className="text-xs text-slate-500">({a.platform})</span>
                </span>
                <button
                  onClick={() => disconnectMutation.mutate(a.id)}
                  className="text-xs text-red-400 hover:underline"
                >
                  Disconnect
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
