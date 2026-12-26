import { useEffect, useState } from "react";
import { Info, PhoneCall, PhoneOff } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import AgentSelect from "../components/AgentSelect.jsx";
import VoiceConsole from "../components/VoiceConsole.jsx";
import RecentCalls from "../components/RecentCalls.jsx";
import { PageLoader } from "../components/Spinner.jsx";
import { useAgents } from "../hooks/useAgents.js";
import { useVoiceEngine } from "../hooks/useVoiceEngine.js";
import ModeToggle, { BROWSER_OPTIONS, PHONE_OPTION } from "../components/ModeToggle.jsx";
import { useToast } from "../components/ToastProvider.jsx";
import { api } from "../services/api.js";
import { PHONE_REGEX } from "../utils/format.js";

const OPTIONS = [...BROWSER_OPTIONS, PHONE_OPTION];
const MODES = OPTIONS.map((o) => o.value);
const E164_REGEX = /^\+[1-9]\d{7,14}$/;

/** "98765 43210" -> "+919876543210"; leaves numbers that already have + as-is. */
function normalizePhone(value) {
  const digits = value.replace(/[\s\-()]/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  return digits;
}

export default function OutboundAgent() {
  const toast = useToast();
  const { agents, loading, error: agentsError } = useAgents();
  const [agentId, setAgentId] = useState(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [phoneSetup, setPhoneSetup] = useState(null);

  const { mode, setMode, voice } = useVoiceEngine(
    {
      onCallSaved: () => {
        setRefreshKey((k) => k + 1);
        toast.success("Call saved to call history.");
      },
    },
    { modes: MODES }
  );
  const isPhone = mode === "phone";

  useEffect(() => {
    if (agentId === null && agents.length) setAgentId(agents[0].id);
  }, [agents, agentId]);

  useEffect(() => {
    if (voice.error) toast.error(voice.error);
  }, [voice.error, toast]);

  // Check whether real calling is configured when that mode is selected.
  useEffect(() => {
    if (!isPhone) return;
    let cancelled = false;
    api
      .telephonyStatus()
      .then((s) => !cancelled && setPhoneSetup(s))
      .catch(() => !cancelled && setPhoneSetup(null));
    return () => {
      cancelled = true;
    };
  }, [isPhone]);

  const active = ["requesting-mic", "connecting", "connected", "ending"].includes(voice.status);

  function handleStart(e) {
    e.preventDefault();
    const found = {};
    const cleanPhone = normalizePhone(phone.trim());
    if (!name.trim()) found.name = "Customer name is required.";
    if (!phone.trim()) found.phone = "Phone number is required.";
    else if (isPhone && !E164_REGEX.test(cleanPhone))
      found.phone = "Use the full number with country code, e.g. +91 98765 43210.";
    else if (!isPhone && !PHONE_REGEX.test(phone.trim()))
      found.phone = "Enter a valid phone number, e.g. +91 98765 43210.";
    setErrors(found);
    if (Object.keys(found).length) return;

    voice.start({
      agentId,
      agent: agents.find((a) => a.id === agentId),
      direction: "outbound",
      customerName: name.trim(),
      customerPhone: isPhone ? cleanPhone : phone.trim(),
    });
  }

  return (
    <>
      <PageHeader
        title="Outbound Voice Agent"
        description={
          isPhone
            ? "The AI agent calls the number below and talks to the person on the phone."
            : "Simulate an outbound call. You play the customer using your microphone and speaker."
        }
      />

      {isPhone ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-50 to-fuchsia-50 p-4 text-sm text-brand-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>
              Real call mode. Twilio will dial this number and the AI assistant will speak on
              the call. Only call numbers you own or have permission to call. Twilio charges
              apply (trial credit works, trial accounts can only call verified numbers).
            </p>
            {phoneSetup && !phoneSetup.configured && (
              <p className="mt-2 font-medium text-red-700">
                Not set up yet. Add to backend/.env: {phoneSetup.missing.join(", ")}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Demo only. No real phone call is placed and the number is not dialed. Choose
            "Real Phone Call" below to have the AI call the number through Twilio.
          </p>
        </div>
      )}

      {loading ? (
        <PageLoader />
      ) : agentsError ? (
        <p className="text-sm text-red-600">{agentsError}</p>
      ) : (
        <>
          <form onSubmit={handleStart} className="space-y-6" noValidate>
            <div className="card grid gap-5 p-5 md:grid-cols-3">
            <AgentSelect agents={agents} value={agentId} onChange={setAgentId} disabled={active} />
            <div>
              <label className="label" htmlFor="customer-name">
                Customer Name
              </label>
              <input
                id="customer-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={active}
                maxLength={100}
                placeholder="Amit Sharma"
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>
            <div>
              <label className="label" htmlFor="customer-phone">
                Customer Phone Number
              </label>
              <input
                id="customer-phone"
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={active}
                maxLength={20}
                inputMode="tel"
                placeholder="+91 98765 43210"
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
            </div>

            <div className="border-t border-slate-100 pt-4 md:col-span-3">
              <ModeToggle value={mode} onChange={setMode} disabled={active} options={OPTIONS} />
            </div>
            </div>

            <div>
              <VoiceConsole voice={voice}>
                <button type="submit" className="btn-primary" disabled={active || !agentId}>
                  <PhoneCall className="h-4 w-4" /> {isPhone ? "Call Now" : "Start Demo Call"}
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  disabled={!["connecting", "connected"].includes(voice.status)}
                  onClick={voice.end}
                >
                  <PhoneOff className="h-4 w-4" /> End Call
                </button>
              </VoiceConsole>
            </div>
          </form>

          <RecentCalls direction="outbound" refreshKey={refreshKey} title="Outbound call history" />
        </>
      )}
    </>
  );
}
