import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/apiClient";
import type { ApiSubscriptionPlan } from "../../types/api";

export function AdminPlans() {
  const queryClient = useQueryClient();
  const plansQuery = useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => api.get<{ plans: ApiSubscriptionPlan[] }>("/admin/plans"),
  });
  const [editing, setEditing] = useState<ApiSubscriptionPlan | null>(null);

  const saveMutation = useMutation({
    mutationFn: (plan: ApiSubscriptionPlan) => api.put(`/admin/plans/${plan.key}`, plan),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-plans"] });
      setEditing(null);
    },
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">
        Pricing and limits are configured here — nothing is hard-coded in the application.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {plansQuery.data?.plans.map((plan) => (
          <div key={plan.key} className="card">
            <h3 className="font-semibold">{plan.name}</h3>
            <p className="text-lg font-bold">${(plan.priceCents / 100).toFixed(0)}/{plan.billingInterval}</p>
            <ul className="mt-2 space-y-1 text-xs text-slate-400">
              <li>{plan.processingMinutesLimit} min/month</li>
              <li>{plan.clipsLimit} clips/month</li>
              <li>{(Number(plan.storageLimitBytes) / 1e9).toFixed(0)} GB storage</li>
            </ul>
            <button onClick={() => setEditing(plan)} className="btn-secondary mt-3 w-full text-xs">
              Edit
            </button>
          </div>
        ))}
      </div>

      {editing && (
        <div className="card max-w-md space-y-3">
          <h3 className="font-semibold">Edit {editing.name}</h3>
          <LabeledNumber
            label="Price (cents)"
            value={editing.priceCents}
            onChange={(v) => setEditing({ ...editing, priceCents: v })}
          />
          <LabeledNumber
            label="Processing minutes limit"
            value={editing.processingMinutesLimit}
            onChange={(v) => setEditing({ ...editing, processingMinutesLimit: v })}
          />
          <LabeledNumber
            label="Clips limit"
            value={editing.clipsLimit}
            onChange={(v) => setEditing({ ...editing, clipsLimit: v })}
          />
          <LabeledNumber
            label="Storage limit (bytes)"
            value={Number(editing.storageLimitBytes)}
            onChange={(v) => setEditing({ ...editing, storageLimitBytes: v })}
          />
          <div className="flex gap-2">
            <button onClick={() => saveMutation.mutate(editing)} className="btn-primary">
              Save
            </button>
            <button onClick={() => setEditing(null)} className="btn-secondary">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LabeledNumber({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-slate-400">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="input"
      />
    </label>
  );
}
