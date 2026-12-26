import { useEffect, useRef } from "react";
import { AudioLines, Bot, User } from "lucide-react";

export default function TranscriptView({
  items,
  emptyText = "The transcript will appear here.",
  height = "h-96",
}) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items]);

  const visible = items.filter((i) => i.text || i.pending);

  return (
    <div
      className={`${height} space-y-4 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-4`}
    >
      {visible.length === 0 && (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
          <div className="rounded-2xl bg-white p-3 text-brand-400 shadow-soft">
            <AudioLines className="h-6 w-6" />
          </div>
          <p className="max-w-xs text-sm text-slate-400">{emptyText}</p>
        </div>
      )}
      {visible.map((m, idx) => {
        const isUser = m.role === "user";
        return (
          <div
            key={m.id ?? idx}
            className={`flex animate-fade-up items-end gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                isUser
                  ? "bg-slate-800 text-white"
                  : "bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white"
              }`}
            >
              {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </div>
            <div className={`flex max-w-[78%] flex-col ${isUser ? "items-end" : "items-start"}`}>
              <span className="mb-1 px-1 text-[11px] font-medium text-slate-400">
                {isUser ? "You / Customer" : "AI Agent"}
              </span>
              <div
                className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  isUser
                    ? "rounded-br-md bg-gradient-to-br from-brand-600 to-brand-700 text-white shadow-glow"
                    : "rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-soft"
                }`}
              >
                {m.text || <span className="italic opacity-70">Transcribing...</span>}
              </div>
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
