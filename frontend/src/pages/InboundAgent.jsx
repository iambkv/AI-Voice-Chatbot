import { useEffect, useState } from "react";
import { Mic, PhoneOff } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import AgentSelect from "../components/AgentSelect.jsx";
import ModeToggle from "../components/ModeToggle.jsx";
import VoiceConsole from "../components/VoiceConsole.jsx";
import RecentCalls from "../components/RecentCalls.jsx";
import { PageLoader } from "../components/Spinner.jsx";
import { useAgents } from "../hooks/useAgents.js";
import { useVoiceEngine } from "../hooks/useVoiceEngine.js";
import { useToast } from "../components/ToastProvider.jsx";

export default function InboundAgent() {
  const toast = useToast();
  const { agents, loading, error: agentsError } = useAgents();
  const [agentId, setAgentId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const { mode, setMode, voice } = useVoiceEngine({
    onCallSaved: () => {
      setRefreshKey((k) => k + 1);
      toast.success("Conversation saved to call history.");
    },
  });

  useEffect(() => {
    if (agentId === null && agents.length) setAgentId(agents[0].id);
  }, [agents, agentId]);

  useEffect(() => {
    if (voice.error) toast.error(voice.error);
  }, [voice.error, toast]);

  const active = ["requesting-mic", "connecting", "connected", "ending"].includes(voice.status);
  const agent = agents.find((a) => a.id === agentId);

  return (
    <>
      <PageHeader
        title="Inbound Voice Agent"
        description="Talk to your agent in the browser as if a customer had called in."
      />

      {loading ? (
        <PageLoader />
      ) : agentsError ? (
        <p className="text-sm text-red-600">{agentsError}</p>
      ) : (
        <>
          <div className="card mb-6 flex flex-wrap items-start gap-6 p-5">
            <div className="w-full max-w-md">
              <AgentSelect agents={agents} value={agentId} onChange={setAgentId} disabled={active} />
            </div>
            <ModeToggle value={mode} onChange={setMode} disabled={active} />
          </div>

          <VoiceConsole voice={voice}>
            <button
              className="btn-primary"
              disabled={active || !agentId}
              onClick={() => voice.start({ agentId, agent, direction: "inbound" })}
            >
              <Mic className="h-4 w-4" /> Start Conversation
            </button>
            <button
              className="btn-danger"
              disabled={!["connecting", "connected"].includes(voice.status)}
              onClick={voice.end}
            >
              <PhoneOff className="h-4 w-4" /> End Conversation
            </button>
            <p className="text-xs text-slate-500">
              {mode === "free"
                ? "Free Mode: use Chrome or Edge. Speak after the agent finishes talking."
                : "Your browser will ask for microphone access. Use headphones to avoid echo."}
            </p>
          </VoiceConsole>

          <RecentCalls direction="inbound" refreshKey={refreshKey} />
        </>
      )}
    </>
  );
}
