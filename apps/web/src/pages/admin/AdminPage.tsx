import { NavLink, Route, Routes } from "react-router-dom";
import { AdminOverview } from "./AdminOverview";
import { AdminUsers } from "./AdminUsers";
import { AdminJobs } from "./AdminJobs";
import { AdminPlans } from "./AdminPlans";
import { AdminAuditLog } from "./AdminAuditLog";
import { AdminErrors } from "./AdminErrors";

const TABS = [
  { to: "/admin", label: "Overview", end: true },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/jobs", label: "Jobs" },
  { to: "/admin/plans", label: "Plans" },
  { to: "/admin/audit-log", label: "Audit log" },
  { to: "/admin/errors", label: "Errors" },
];

export function AdminPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="text-sm text-slate-400">System usage, jobs, plans, and moderation.</p>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-800">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `whitespace-nowrap px-3 py-2 text-sm font-medium ${
                isActive ? "border-b-2 border-brand-500 text-brand-300" : "text-slate-400 hover:text-slate-200"
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
      <Routes>
        <Route index element={<AdminOverview />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="jobs" element={<AdminJobs />} />
        <Route path="plans" element={<AdminPlans />} />
        <Route path="audit-log" element={<AdminAuditLog />} />
        <Route path="errors" element={<AdminErrors />} />
      </Routes>
    </div>
  );
}
