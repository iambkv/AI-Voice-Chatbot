import { useEffect, useState } from "react";
import PageHeader from "../components/PageHeader.jsx";
import CallsTable from "../components/CallsTable.jsx";
import CallDetailModal from "../components/CallDetailModal.jsx";
import { PageLoader } from "../components/Spinner.jsx";
import { api, getErrorMessage } from "../services/api.js";
import { useToast } from "../components/ToastProvider.jsx";

export default function CallHistory() {
  const toast = useToast();
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [direction, setDirection] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listCalls({ direction: direction || undefined, status: status || undefined, limit: 200 })
      .then((c) => !cancelled && setCalls(c))
      .catch((err) => !cancelled && toast.error(getErrorMessage(err, "Could not load calls")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [direction, status, toast]);

  return (
    <>
      <PageHeader title="Call History" description="Every conversation with its full transcript.">
        <div className="flex gap-2">
          <select className="input w-auto" value={direction} onChange={(e) => setDirection(e.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            <option value="inbound">Inbound</option>
            <option value="outbound">Outbound</option>
          </select>
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="in_progress">In progress</option>
          </select>
        </div>
      </PageHeader>

      <div className="card">
        {loading ? <PageLoader /> : <CallsTable calls={calls} onSelect={(c) => setSelected(c.id)} />}
      </div>
      {selected && <CallDetailModal callId={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
