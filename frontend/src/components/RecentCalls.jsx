import { useCallback, useEffect, useState } from "react";
import { api, getErrorMessage } from "../services/api.js";
import CallDetailModal from "./CallDetailModal.jsx";
import CallsTable from "./CallsTable.jsx";
import { PageLoader } from "./Spinner.jsx";

/** Conversation history for one call direction. Reloads when refreshKey changes. */
export default function RecentCalls({ direction, refreshKey, title = "Conversation history" }) {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setCalls(await api.listCalls({ direction, limit: 10 }));
    } catch (err) {
      setError(getErrorMessage(err, "Could not load history"));
    } finally {
      setLoading(false);
    }
  }, [direction]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  return (
    <div className="card mt-6">
      <h2 className="border-b border-slate-200 px-5 py-4 font-semibold">{title}</h2>
      {loading ? (
        <PageLoader />
      ) : error ? (
        <p className="px-5 py-6 text-sm text-red-600">{error}</p>
      ) : (
        <CallsTable calls={calls} compact={direction === "inbound"} onSelect={(c) => setSelected(c.id)} />
      )}
      {selected && <CallDetailModal callId={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
