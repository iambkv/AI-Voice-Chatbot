import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api, getErrorMessage } from "../services/api.js";
import { formatDateTime, formatDuration } from "../utils/format.js";
import StatusBadge from "./StatusBadge.jsx";
import TranscriptView from "./TranscriptView.jsx";
import { PageLoader } from "./Spinner.jsx";

export default function CallDetailModal({ callId, onClose }) {
  const [call, setCall] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getCall(callId)
      .then((c) => !cancelled && setCall(c))
      .catch((e) => !cancelled && setError(getErrorMessage(e, "Could not load call")));
    return () => {
      cancelled = true;
    };
  }, [callId]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-lg font-semibold">Call #{callId}</h2>
          <button onClick={onClose} aria-label="Close" className="text-slate-500 hover:text-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {!call && !error && <PageLoader />}
        {call && (
          <>
            <dl className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Agent</dt>
                <dd className="font-medium">{call.agent_name || "Deleted agent"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Type</dt>
                <dd><StatusBadge value={call.direction} /></dd>
              </div>
              <div>
                <dt className="text-slate-500">Status</dt>
                <dd><StatusBadge value={call.status} /></dd>
              </div>
              <div>
                <dt className="text-slate-500">Duration</dt>
                <dd className="font-medium tabular-nums">{formatDuration(call.duration_seconds)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Started</dt>
                <dd className="font-medium">{formatDateTime(call.started_at)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Customer</dt>
                <dd className="font-medium">
                  {[call.customer_name, call.customer_phone].filter(Boolean).join(" · ") || "-"}
                </dd>
              </div>
            </dl>
            <TranscriptView
              items={call.transcripts}
              emptyText="No transcript was recorded for this call."
              height="h-80"
            />
          </>
        )}
      </div>
    </div>
  );
}
