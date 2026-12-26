const TONES = {
  indigo: "from-brand-500 to-brand-700",
  blue: "from-sky-400 to-blue-600",
  purple: "from-fuchsia-400 to-purple-600",
  green: "from-emerald-400 to-teal-600",
};

export default function StatCard({ label, value, icon: Icon, tone = "indigo", hint }) {
  const grad = TONES[tone] || TONES.indigo;
  return (
    <div className="card group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div
        className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br ${grad} opacity-10 blur-2xl transition group-hover:opacity-25`}
      />
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className={`rounded-xl bg-gradient-to-br ${grad} p-2.5 text-white shadow-sm`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
