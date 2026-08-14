import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/apiClient";
import type { ApiSubscriptionPlan, ApiUsage } from "../types/api";
import { formatBytes, usagePercent } from "../lib/format";

export function SubscriptionPage() {
  const queryClient = useQueryClient();
  const subscriptionQuery = useQuery({
    queryKey: ["subscription"],
    queryFn: () =>
      api.get<{ plan: ApiSubscriptionPlan; usage: ApiUsage }>("/subscription"),
  });
  const plansQuery = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: () => api.get<{ plans: ApiSubscriptionPlan[] }>("/subscription/plans"),
  });

  const changePlanMutation = useMutation({
    mutationFn: (planKey: string) => api.post("/subscription/change-plan", { planKey }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscription"] }),
  });

  const current = subscriptionQuery.data;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Usage & plan</h1>
        <p className="text-sm text-slate-400">Track your usage and manage your subscription.</p>
      </div>

      {current && (
        <div className="grid gap-4 sm:grid-cols-3">
          <UsageCard
            label="Processing minutes"
            used={current.usage.processingMinutesUsed}
            limit={current.plan.processingMinutesLimit}
          />
          <UsageCard label="Clips generated" used={current.usage.clipsGeneratedUsed} limit={current.plan.clipsLimit} />
          <div className="card">
            <p className="text-xs uppercase tracking-wide text-slate-500">Storage used</p>
            <p className="mt-1 text-lg font-semibold">
              {formatBytes(current.usage.storageBytesUsed)}
              <span className="text-sm font-normal text-slate-500">
                {" "}
                / {formatBytes(Number(current.plan.storageLimitBytes))}
              </span>
            </p>
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-3 font-semibold">Plans</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {plansQuery.data?.plans.map((plan) => {
            const isCurrent = current?.plan.key === plan.key;
            return (
              <div key={plan.key} className={`card ${isCurrent ? "border-brand-500" : ""}`}>
                <h3 className="font-semibold">{plan.name}</h3>
                <p className="mt-1 text-2xl font-bold">
                  ${(plan.priceCents / 100).toFixed(0)}
                  <span className="text-sm font-normal text-slate-500">/{plan.billingInterval}</span>
                </p>
                <ul className="mt-3 space-y-1 text-xs text-slate-400">
                  <li>{plan.processingMinutesLimit} processing minutes / month</li>
                  <li>{plan.clipsLimit} clips / month</li>
                  <li>{formatBytes(Number(plan.storageLimitBytes))} storage</li>
                </ul>
                <button
                  onClick={() => changePlanMutation.mutate(plan.key)}
                  disabled={isCurrent || changePlanMutation.isPending}
                  className={isCurrent ? "btn-secondary mt-4 w-full" : "btn-primary mt-4 w-full"}
                >
                  {isCurrent ? "Current plan" : "Switch to this plan"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function UsageCard({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = usagePercent(used, limit);
  return (
    <div className="card">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold">
        {used} <span className="text-sm font-normal text-slate-500">/ {limit}</span>
      </p>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full ${pct > 90 ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
