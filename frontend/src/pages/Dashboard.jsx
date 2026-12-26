import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  AudioLines,
  CheckCircle2,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
} from "lucide-react";
import StatCard from "../components/StatCard.jsx";
import CallsTable from "../components/CallsTable.jsx";
import CallDetailModal from "../components/CallDetailModal.jsx";
import { PageLoader } from "../components/Spinner.jsx";
import { api, getErrorMessage } from "../services/api.js";
import { useToast } from "../components/ToastProvider.jsx";
import { parseApiDate } from "../utils/format.js";

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** Calls per day for the last 7 days (local time). */
function lastSevenDays(calls) {
  const days = [...Array(7)].map((_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    return { date: d, inbound: 0, outbound: 0 };
  });
  for (const c of calls) {
    const d = parseApiDate(c.started_at);
    if (!d) continue;
    d.setHours(0, 0, 0, 0);
    const day = days.find((x) => x.date.getTime() === d.getTime());
    if (day) day[c.direction === "outbound" ? "outbound" : "inbound"] += 1;
  }
  return days;
}

function ActivityChart({ calls }) {
  const days = useMemo(() => lastSevenDays(calls), [calls]);
  const max = Math.max(1, ...days.map((d) => d.inbound + d.outbound));
  return (
    <div className="card p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Call activity</h2>
          <p className="text-xs text-slate-500">Last 7 days</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Inbound
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-400" /> Outbound
          </span>
        </div>
      </div>
      <div className="flex h-48 items-end gap-3">
        {days.map((d) => {
          const total = d.inbound + d.outbound;
          return (
            <div key={d.date.toISOString()} className="group flex flex-1 flex-col items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 opacity-0 transition group-hover:opacity-100">
                {total}
              </span>
              <div className="flex h-36 w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-xl bg-slate-100">
                <div
                  className="w-full bg-fuchsia-400 transition-all duration-500"
                  style={{ height: `${(d.outbound / max) * 100}%` }}
                />
                <div
                  className="w-full bg-gradient-to-t from-brand-600 to-brand-400 transition-all duration-500"
                  style={{ height: `${(d.inbound / max) * 100}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                {d.date.toLocaleDateString(undefined, { weekday: "short" })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SuccessRing({ stats }) {
  const total = stats?.total_calls || 0;
  const ok = stats?.successful_calls || 0;
  const rate = total ? Math.round((ok / total) * 100) : 0;
  const r = 52;
  const circ = 2 * Math.PI * r;
  return (
    <div className="card flex flex-col p-5">
      <h2 className="font-semibold text-slate-900">Success rate</h2>
      <p className="text-xs text-slate-500">Completed out of all calls</p>
      <div className="relative mx-auto my-4 h-36 w-36">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <defs>
            <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7350ff" />
              <stop offset="100%" stopColor="#d946ef" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r={r} fill="none" stroke="#eef0f4" strokeWidth="12" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="url(#ring)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={circ - (rate / 100) * circ}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold text-slate-900">{rate}%</span>
          <span className="text-[11px] text-slate-400">success</span>
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 text-center text-xs">
        <div className="rounded-xl bg-emerald-50 py-2">
          <p className="font-bold text-emerald-700">{ok}</p>
          <p className="text-emerald-600/80">Completed</p>
        </div>
        <div className="rounded-xl bg-rose-50 py-2">
          <p className="font-bold text-rose-700">{stats?.failed_calls || 0}</p>
          <p className="text-rose-600/80">Failed</p>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getStats(), api.listCalls({ limit: 200 })])
      .then(([s, c]) => {
        if (cancelled) return;
        setStats(s);
        setCalls(c);
      })
      .catch((err) => !cancelled && toast.error(getErrorMessage(err, "Could not load dashboard")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const total = stats?.total_calls ?? 0;
  const pct = (n) => (total ? `${Math.round((n / total) * 100)}% of all calls` : "No calls yet");

  return (
    <>
      {/* Hero */}
      <div className="relative mb-6 overflow-hidden rounded-3xl bg-slate-950 p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-20 h-72 w-72 rounded-full bg-brand-600/50 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-40 h-60 w-60 rounded-full bg-fuchsia-600/30 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-200">
              <AudioLines className="h-3.5 w-3.5" /> Voice AI workspace
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{greeting()} 👋</h1>
            <p className="mt-2 text-sm text-slate-300">
              Talk to your AI agents in Hindi, English or Hinglish. Test them in the browser or
              have them call a real phone.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/inbound"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-brand-50"
            >
              <PhoneIncoming className="h-4 w-4" /> Start inbound
            </Link>
            <Link
              to="/outbound"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              <PhoneOutgoing className="h-4 w-4" /> Outbound call <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {loading ? (
        <PageLoader />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total Calls" value={total} icon={PhoneCall} tone="indigo" hint="All conversations" />
            <StatCard
              label="Inbound Calls"
              value={stats?.inbound_calls ?? 0}
              icon={PhoneIncoming}
              tone="blue"
              hint={pct(stats?.inbound_calls ?? 0)}
            />
            <StatCard
              label="Outbound Calls"
              value={stats?.outbound_calls ?? 0}
              icon={PhoneOutgoing}
              tone="purple"
              hint={pct(stats?.outbound_calls ?? 0)}
            />
            <StatCard
              label="Successful Calls"
              value={stats?.successful_calls ?? 0}
              icon={CheckCircle2}
              tone="green"
              hint={pct(stats?.successful_calls ?? 0)}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ActivityChart calls={calls} />
            </div>
            <SuccessRing stats={stats} />
          </div>

          <div className="card mt-6 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4">
              <div>
                <h2 className="font-semibold text-slate-900">Recent Calls</h2>
                <p className="text-xs text-slate-500">Click a call to read its transcript</p>
              </div>
              <Link
                to="/calls"
                className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                View all <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <CallsTable calls={calls.slice(0, 8)} onSelect={(c) => setSelected(c.id)} />
          </div>
        </>
      )}
      {selected && <CallDetailModal callId={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
