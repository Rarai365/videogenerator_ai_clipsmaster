import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: "🏠" },
  { to: "/upload", label: "Upload", icon: "⬆️" },
  { to: "/clips", label: "Clip Library", icon: "🎬" },
  { to: "/publish", label: "Publishing", icon: "📣" },
  { to: "/subscription", label: "Usage & Plan", icon: "📊" },
  { to: "/settings", label: "Settings", icon: "⚙️" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-800 bg-slate-900/60 p-4 transition-transform md:static md:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-8 flex items-center gap-2 px-2">
          <span className="text-xl">🎞️</span>
          <span className="text-lg font-semibold tracking-tight">ClipForge</span>
        </div>
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-brand-500/15 text-brand-300"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                }`
              }
            >
              <span>{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
          {user?.role === "ADMIN" && (
            <NavLink
              to="/admin"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive ? "bg-amber-500/15 text-amber-300" : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                }`
              }
            >
              <span>🛡️</span>
              Admin
            </NavLink>
          )}
        </nav>
        <div className="absolute bottom-4 left-4 right-4">
          <div className="rounded-lg bg-slate-800/60 p-3 text-xs text-slate-400">
            <p className="truncate font-medium text-slate-200">{user?.name}</p>
            <p className="truncate">{user?.email}</p>
          </div>
          <button
            onClick={() => {
              void logout().then(() => navigate("/login"));
            }}
            className="mt-2 w-full rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Log out
          </button>
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/40 px-4 py-3 md:hidden">
          <button onClick={() => setMobileNavOpen(true)} className="text-slate-300">
            ☰
          </button>
          <span className="font-semibold">ClipForge</span>
          <span />
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
