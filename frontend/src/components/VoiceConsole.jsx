import { AlertCircle, MessagesSquare } from "lucide-react";
import { formatDuration } from "../utils/format.js";
import TranscriptView from "./TranscriptView.jsx";
import VoiceOrb from "./VoiceOrb.jsx";

const STATUS_UI = {
  idle: { label: "Ready to start", pill: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
  "requesting-mic": { label: "Waiting for microphone...", pill: "bg-amber-50 text-amber-700", dot: "bg-amber-500 animate-pulse" },
  connecting: { label: "Connecting...", pill: "bg-amber-50 text-amber-700", dot: "bg-amber-500 animate-pulse" },
  connected: { label: "Live", pill: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500 animate-pulse" },
  ending: { label: "Ending call...", pill: "bg-amber-50 text-amber-700", dot: "bg-amber-500 animate-pulse" },
  error: { label: "Connection error", pill: "bg-rose-50 text-rose-700", dot: "bg-rose-500" },
};

const ACTIVITY_LABEL = {
  listening: "Listening to you...",
  "user-speaking": "You are speaking",
  thinking: "Thinking...",
  "ai-speaking": "AI is speaking",
};

/** Voice orb, live status, timer, controls and real-time transcript. */
export default function VoiceConsole({ voice, children }) {
  const { status, activity, error, transcript, seconds, statusText } = voice;
  const base = STATUS_UI[status];
  // Phone calls report their own status (ringing, connected...).
  const usePhoneText = statusText && status !== "idle" && status !== "error";
  const label = usePhoneText ? statusText : base.label;
  const subtitle =
    status === "connected" && !statusText
      ? ACTIVITY_LABEL[activity]
      : status === "idle"
        ? "Press start and allow the microphone"
        : status === "error"
          ? "See the message below"
          : "Please wait";
  const messages = transcript.filter((m) => m.text).length;

  return (
    <div className="card overflow-hidden">
      <div className="grid lg:grid-cols-[340px_1fr]">
        {/* Control panel */}
        <div className="relative flex flex-col items-center gap-4 border-b border-slate-100 bg-gradient-to-b from-brand-50 via-white to-white p-6 lg:border-b-0 lg:border-r">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${base.pill}`}>
            <span className={`h-2 w-2 rounded-full ${base.dot}`} />
            {label}
          </span>

          <VoiceOrb status={status} activity={activity} />

          <div className="text-center">
            <p className="text-3xl font-bold tabular-nums tracking-tight text-slate-900">
              {formatDuration(seconds)}
            </p>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </div>

          {error && (
            <div className="flex w-full items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex w-full flex-col gap-2 [&>p]:text-center">{children}</div>
        </div>

        {/* Transcript */}
        <div className="flex min-w-0 flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <MessagesSquare className="h-4 w-4 text-brand-500" /> Live transcript
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {messages} {messages === 1 ? "message" : "messages"}
            </span>
          </div>
          <TranscriptView
            items={transcript}
            emptyText="Start a conversation and the live transcript will appear here."
            height="h-[440px]"
          />
        </div>
      </div>
    </div>
  );
}
