import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  AudioLines,
  Bot,
  History,
  LayoutDashboard,
  Menu,
  PhoneIncoming,
  PhoneOutgoing,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { api } from "../services/api.js";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/agents", label: "Agent Builder", icon: Bot },
  { to: "/inbound", label: "Inbound Agent", icon: PhoneIncoming },
  { to: "/outbound", label: "Outbound Agent", icon: PhoneOutgoing },
  { to: "/calls", label: "Call History", icon: History },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

const HEALTH_POLL_MS = 30000;

/** Polls /api/health so the sidebar can show which engines are ready. */
function useHealth() {
  const [health, setHealth] = useState(null);
  const [online, setOnline] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const check = () =>
      api
        .health()
        .then((h) => {
          if (cancelled) return;
          setHealth(h);
          setOnline(true);
        })
        .catch(() => !cancelled && setOnline(false));
    check();
    const id = setInterval(check, HEALTH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return { health, online };
}

function Dot({ ok }) {
  return (
    <span
      className={`h-2 w-2 rounded-full ${
        ok === null ? "bg-slate-500" : ok ? "bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70" : "bg-rose-400"
      }`}
    />
  );
}

function EngineStatus({ health, online }) {
  const rows = [
    { label: "Backend", ok: online },
    { label: "Free Mode (Gemini)", ok: online ? !!health?.gemini_configured : null },
    { label: "Premium (OpenAI)", ok: online ? !!health?.openai_configured : null },
    { label: "Phone (Twilio)", ok: online ? !!health?.phone_calls_configured : null },
  ];
  return (
    <div className="mx-3 mb-3 rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Engine status
      </p>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between text-xs text-slate-300">
            {r.label}
            <Dot ok={r.ok} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SidebarContent({ onNavigate, health, online }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* decorative glow */}
      <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-brand-600/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-20 h-56 w-56 rounded-full bg-fuchsia-600/25 blur-3xl" />

      <div className="relative flex items-center gap-3 px-6 py-6">
        <div className="rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500 p-2.5 text-white shadow-glow">
          <AudioLines className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-bold leading-tight text-white">AI Voice Agent</p>
          <p className="text-[11px] text-slate-400">Conversational AI studio</p>
        </div>
      </div>

      <p className="relative px-6 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Menu
      </p>
      <nav className="relative flex-1 space-y-1 px-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-white/10 text-white"
                  : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-brand-400 to-fuchsia-400" />
                )}
                <Icon className={`h-[18px] w-[18px] ${isActive ? "text-brand-300" : ""}`} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="relative">
        <EngineStatus health={health} online={online} />
      </div>
    </div>
  );
}

function TopBar({ online }) {
  const { pathname } = useLocation();
  const current = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)));
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return (
    <div className="mb-6 hidden items-center justify-between lg:flex">
      <p className="text-sm text-slate-500">
        <span className="font-medium text-slate-400">Workspace</span>
        <span className="mx-2 text-slate-300">/</span>
        <span className="font-semibold text-slate-700">{current?.label || "Dashboard"}</span>
      </p>
      <div className="flex items-center gap-3">
        <span className="text-sm text-slate-500">{today}</span>
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
            online === false
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${online === false ? "bg-rose-500" : "bg-emerald-500"}`} />
          {online === false ? "Backend offline" : online ? "All systems live" : "Checking..."}
        </span>
      </div>
    </div>
  );
}

export default function DashboardLayout() {
  const [open, setOpen] = useState(false);
  const { health, online } = useHealth();

  return (
    <div className="min-h-screen lg:flex lg:gap-6 lg:p-4">
      {/* Desktop floating sidebar */}
      <aside className="sticky top-4 hidden h-[calc(100vh-2rem)] w-64 shrink-0 rounded-3xl bg-slate-950 shadow-2xl shadow-brand-950/20 lg:block">
        <SidebarContent health={health} online={online} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 bg-slate-950">
            <button
              className="absolute right-4 top-6 z-10 text-slate-400 hover:text-white"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setOpen(false)} health={health} online={online} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-slate-950 px-4 py-3 text-white lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-6 w-6" />
          </button>
          <span className="font-bold">AI Voice Agent</span>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:px-4 lg:py-4">
          <TopBar online={online} />
          <div className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
