import { useEffect, useState } from "react";
import { Bot, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { initials } from "../utils/format.js";
import PageHeader from "../components/PageHeader.jsx";
import { PageLoader } from "../components/Spinner.jsx";
import { useAgents } from "../hooks/useAgents.js";
import { useToast } from "../components/ToastProvider.jsx";
import { api, getErrorMessage } from "../services/api.js";

const LANGUAGES = ["Hindi", "English", "Hinglish"];
const VOICES = [
  "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse", "marin", "cedar",
];

const EMPTY = {
  name: "",
  description: "",
  system_prompt: "",
  language: "Hinglish",
  voice: "alloy",
  welcome_message: "",
};

function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = "Agent name is required.";
  else if (form.name.length > 100) errors.name = "Max 100 characters.";
  if (form.description.length > 500) errors.description = "Max 500 characters.";
  if (!form.system_prompt.trim()) errors.system_prompt = "System prompt is required.";
  else if (form.system_prompt.length > 8000) errors.system_prompt = "Max 8000 characters.";
  if (form.welcome_message.length > 500) errors.welcome_message = "Max 500 characters.";
  return errors;
}

function Field({ label, error, children, htmlFor }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export default function AgentBuilder() {
  const toast = useToast();
  const { agents, loading, error, reload } = useAgents();
  const [selectedId, setSelectedId] = useState(null); // null = new agent
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Select the first agent once the list loads.
  useEffect(() => {
    if (!loading && agents.length && selectedId === null && form === EMPTY) {
      selectAgent(agents[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, agents]);

  function selectAgent(agent) {
    setSelectedId(agent.id);
    setErrors({});
    setForm({
      name: agent.name,
      description: agent.description || "",
      system_prompt: agent.system_prompt,
      language: agent.language,
      voice: agent.voice,
      welcome_message: agent.welcome_message || "",
    });
  }

  function newAgent() {
    setSelectedId(null);
    setErrors({});
    setForm({ ...EMPTY });
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSave(e) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim(), system_prompt: form.system_prompt.trim() };
      const saved =
        selectedId === null
          ? await api.createAgent(payload)
          : await api.updateAgent(selectedId, payload);
      setSelectedId(saved.id);
      await reload();
      toast.success(`Agent "${saved.name}" saved.`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save agent"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(agent) {
    if (!window.confirm(`Delete "${agent.name}"? Past calls will be kept.`)) return;
    try {
      await api.deleteAgent(agent.id);
      toast.success("Agent deleted.");
      if (agent.id === selectedId) newAgent();
      await reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete agent"));
    }
  }

  return (
    <>
      <PageHeader title="AI Agent Builder" description="Configure how your voice agents behave and sound.">
        <button className="btn-secondary" onClick={newAgent}>
          <Plus className="h-4 w-4" /> New agent
        </button>
      </PageHeader>

      {loading ? (
        <PageLoader />
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-fit space-y-3 lg:col-span-1">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Your agents ({agents.length})
            </p>
            {agents.length === 0 && (
              <div className="card p-5 text-sm text-slate-500">No agents yet. Create your first one.</div>
            )}
            {agents.map((a) => {
              const active = a.id === selectedId;
              return (
                <div
                  key={a.id}
                  className={`card flex items-center gap-3 p-4 transition ${
                    active ? "border-brand-300 ring-4 ring-brand-100" : "hover:border-slate-300"
                  }`}
                >
                  <button
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    onClick={() => selectAgent(a)}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500 text-sm font-bold text-white shadow-sm">
                      {initials(a.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{a.name}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">
                          {a.language}
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold capitalize text-slate-600">
                          {a.voice}
                        </span>
                      </div>
                    </div>
                  </button>
                  <button
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => handleDelete(a)}
                    aria-label={`Delete ${a.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSave} className="card space-y-5 p-6 lg:col-span-2" noValidate>
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="rounded-xl bg-brand-50 p-2.5 text-brand-600">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">
                  {selectedId === null ? "Create a new agent" : "Edit agent"}
                </h2>
                <p className="text-xs text-slate-500">
                  Personality, language and voice used in every conversation.
                </p>
              </div>
            </div>

            <Field label="Agent Name" error={errors.name} htmlFor="name">
              <input id="name" className="input" value={form.name} onChange={set("name")} maxLength={100} />
            </Field>

            <Field label="Agent Description" error={errors.description} htmlFor="description">
              <input
                id="description"
                className="input"
                value={form.description}
                onChange={set("description")}
                maxLength={500}
              />
            </Field>

            <Field label="System Prompt" error={errors.system_prompt} htmlFor="system_prompt">
              <textarea
                id="system_prompt"
                className="input min-h-[140px]"
                value={form.system_prompt}
                onChange={set("system_prompt")}
                placeholder="Describe who the agent is, what it can help with, and how it should behave."
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Language" htmlFor="language">
                <select id="language" className="input" value={form.language} onChange={set("language")}>
                  {LANGUAGES.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </Field>
              <Field label="Voice" htmlFor="voice">
                <select id="voice" className="input" value={form.voice} onChange={set("voice")}>
                  {VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Welcome Message" error={errors.welcome_message} htmlFor="welcome">
              <input
                id="welcome"
                className="input"
                value={form.welcome_message}
                onChange={set("welcome_message")}
                maxLength={500}
                placeholder="What the agent says first when the call connects"
              />
            </Field>

            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Agent
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
