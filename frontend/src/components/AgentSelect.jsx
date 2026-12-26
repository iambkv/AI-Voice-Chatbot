export default function AgentSelect({ agents, value, onChange, disabled }) {
  return (
    <div>
      <label className="label" htmlFor="agent-select">
        Agent
      </label>
      <select
        id="agent-select"
        className="input"
        value={value ?? ""}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
      >
        {agents.length === 0 && <option value="">No agents available</option>}
        {agents.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} ({a.language}, {a.voice})
          </option>
        ))}
      </select>
    </div>
  );
}
