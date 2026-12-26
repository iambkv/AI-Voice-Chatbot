import { Phone, Sparkles, Zap } from "lucide-react";

export const BROWSER_OPTIONS = [
  { value: "free", label: "Free Mode", hint: "Browser voice + Gemini free tier", icon: Zap },
  { value: "premium", label: "Premium", hint: "OpenAI Realtime (paid)", icon: Sparkles },
];

export const PHONE_OPTION = {
  value: "phone",
  label: "Real Phone Call",
  hint: "Twilio calls the number and the AI talks on the phone",
  icon: Phone,
};

export default function ModeToggle({ value, onChange, disabled, options = BROWSER_OPTIONS }) {
  return (
    <div>
      <span className="label">Voice engine</span>
      <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
        {options.map((o) => {
          const Icon = o.icon;
          const active = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange(o.value)}
              title={o.hint}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                active ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {Icon && <Icon className="h-4 w-4" />}
              {o.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">{options.find((o) => o.value === value)?.hint}</p>
    </div>
  );
}
