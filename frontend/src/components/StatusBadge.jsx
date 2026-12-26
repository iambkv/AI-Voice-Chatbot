const VARIANTS = {
  completed: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" },
  failed: { cls: "bg-rose-50 text-rose-700 ring-rose-600/15", dot: "bg-rose-500" },
  in_progress: { cls: "bg-amber-50 text-amber-700 ring-amber-600/15", dot: "bg-amber-500 animate-pulse" },
  inbound: { cls: "bg-sky-50 text-sky-700 ring-sky-600/15", dot: "bg-sky-500" },
  outbound: { cls: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/15", dot: "bg-fuchsia-500" },
};

const LABELS = {
  completed: "Completed",
  failed: "Failed",
  in_progress: "In progress",
  inbound: "Inbound",
  outbound: "Outbound",
};

export default function StatusBadge({ value }) {
  const v = VARIANTS[value] || { cls: "bg-slate-100 text-slate-700 ring-slate-600/10", dot: "bg-slate-400" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${v.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${v.dot}`} />
      {LABELS[value] || value}
    </span>
  );
}
