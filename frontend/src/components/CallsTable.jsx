import { ChevronRight, PhoneCall } from "lucide-react";
import { formatDateTime, formatDuration, initials } from "../utils/format.js";
import StatusBadge from "./StatusBadge.jsx";

export default function CallsTable({ calls, onSelect, compact = false }) {
  if (!calls.length) {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
        <div className="rounded-2xl bg-brand-50 p-3 text-brand-500">
          <PhoneCall className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-slate-700">No calls yet</p>
        <p className="text-xs text-slate-500">Start a conversation and it will show up here.</p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <th className="px-5 py-3">Agent</th>
            <th className="px-5 py-3">Type</th>
            {!compact && <th className="px-5 py-3">Customer</th>}
            <th className="px-5 py-3">Status</th>
            <th className="px-5 py-3">Duration</th>
            <th className="px-5 py-3">Started</th>
            {onSelect && <th className="px-3 py-3" />}
          </tr>
        </thead>
        <tbody>
          {calls.map((c) => (
            <tr
              key={c.id}
              onClick={onSelect ? () => onSelect(c) : undefined}
              className={`border-t border-slate-100 transition ${
                onSelect ? "group cursor-pointer hover:bg-brand-50/50" : ""
              }`}
            >
              <td className="px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-100 to-fuchsia-100 text-xs font-bold text-brand-700">
                    {initials(c.agent_name || "AI")}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{c.agent_name || "Deleted agent"}</p>
                    <p className="text-xs capitalize text-slate-400">
                      {c.channel === "twilio" ? "Phone call" : "Browser"}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-5 py-3.5">
                <StatusBadge value={c.direction} />
              </td>
              {!compact && (
                <td className="px-5 py-3.5 text-slate-600">
                  {c.customer_name || c.customer_phone ? (
                    <div>
                      <p className="font-medium text-slate-700">{c.customer_name || "-"}</p>
                      {c.customer_phone && <p className="text-xs text-slate-400">{c.customer_phone}</p>}
                    </div>
                  ) : (
                    "-"
                  )}
                </td>
              )}
              <td className="px-5 py-3.5">
                <StatusBadge value={c.status} />
              </td>
              <td className="px-5 py-3.5 font-medium tabular-nums text-slate-700">
                {formatDuration(c.duration_seconds)}
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">{formatDateTime(c.started_at)}</td>
              {onSelect && (
                <td className="px-3 py-3.5 text-slate-300 transition group-hover:text-brand-500">
                  <ChevronRight className="h-4 w-4" />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
