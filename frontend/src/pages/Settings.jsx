import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Mic, RefreshCw, XCircle } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import { Spinner } from "../components/Spinner.jsx";
import { API_BASE_URL, api, getErrorMessage } from "../services/api.js";
import { useToast } from "../components/ToastProvider.jsx";

function Row({ label, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-900">{children}</span>
    </div>
  );
}

function Ok({ ok, yes, no }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-green-700">
      <CheckCircle2 className="h-4 w-4" /> {yes}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-red-700">
      <XCircle className="h-4 w-4" /> {no}
    </span>
  );
}

export default function Settings() {
  const toast = useToast();
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [micState, setMicState] = useState(null);

  const check = useCallback(async () => {
    setLoading(true);
    setHealthError(null);
    try {
      setHealth(await api.health());
    } catch (err) {
      setHealth(null);
      setHealthError(getErrorMessage(err, "Backend unreachable"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  async function testMic() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState("unsupported");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      setMicState("ok");
      toast.success("Microphone access works.");
    } catch (err) {
      setMicState("denied");
      toast.error(
        err?.name === "NotFoundError" ? "No microphone found." : "Microphone permission denied."
      );
    }
  }

  return (
    <>
      <PageHeader title="Settings" description="Connection status and environment checks." />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">Backend</h2>
            <button className="btn-secondary" onClick={check} disabled={loading}>
              {loading ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Recheck
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            <Row label="API URL">{API_BASE_URL}</Row>
            <Row label="Server">
              <Ok ok={!!health} yes="Reachable" no={healthError || "Unreachable"} />
            </Row>
            <Row label="OpenAI API key">
              <Ok ok={health?.openai_configured} yes="Configured on server" no="Not configured" />
            </Row>
            <Row label="Realtime model">{health?.realtime_model || "-"}</Row>
            <Row label="Transcription model">{health?.transcribe_model || "-"}</Row>
            <Row label="Free Mode (Gemini) key">
              <Ok ok={health?.gemini_configured} yes="Configured on server" no="Not configured" />
            </Row>
            <Row label="Gemini model">{health?.gemini_model || "-"}</Row>
            <Row label="Real phone calls (Twilio)">
              <Ok
                ok={health?.phone_calls_configured}
                yes="Configured"
                no={
                  health?.phone_calls_missing?.length
                    ? `Missing: ${health.phone_calls_missing.join(", ")}`
                    : "Not configured"
                }
              />
            </Row>
            <Row label="Public URL (ngrok)">{health?.public_base_url || "-"}</Row>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            The permanent API key lives only in <code>backend/.env</code>. The browser receives a
            short-lived credential for each conversation.
          </p>
        </div>

        <div className="card p-5">
          <h2 className="mb-2 font-semibold">Microphone</h2>
          <p className="mb-4 text-sm text-slate-500">
            Check that your browser can access the microphone before starting a conversation.
          </p>
          <button className="btn-primary" onClick={testMic}>
            <Mic className="h-4 w-4" /> Test microphone
          </button>
          {micState === "ok" && <p className="mt-3 text-sm text-green-700">Microphone is available.</p>}
          {micState === "denied" && (
            <p className="mt-3 text-sm text-red-700">
              Access blocked. Click the lock icon in the address bar and allow the microphone.
            </p>
          )}
          {micState === "unsupported" && (
            <p className="mt-3 text-sm text-red-700">
              Not supported here. Use Chrome, Edge or Safari on https or localhost.
            </p>
          )}

          <h2 className="mb-2 mt-8 font-semibold">Telephony</h2>
          <p className="text-sm text-slate-500">
            Real outbound calls work through Twilio (Outbound page, "Real Phone Call"). Set the
            TWILIO_* values and PUBLIC_BASE_URL in <code>backend/.env</code>. Exotel is planned
            for a later phase.
          </p>
        </div>
      </div>
    </>
  );
}
