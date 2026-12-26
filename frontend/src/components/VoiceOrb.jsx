import { Loader2, Mic, MicOff } from "lucide-react";

/** Animated orb that reflects the conversation state. */
export default function VoiceOrb({ status, activity }) {
  const live = status === "connected";
  const busy = ["requesting-mic", "connecting", "ending"].includes(status);
  const speaking = live && activity === "ai-speaking";
  const userTalking = live && activity === "user-speaking";
  const thinking = live && activity === "thinking";
  const moving = speaking || userTalking;

  let core = "from-slate-300 to-slate-400";
  if (status === "error") core = "from-rose-500 to-orange-400";
  else if (busy) core = "from-amber-400 to-orange-400";
  else if (speaking) core = "from-brand-500 via-fuchsia-500 to-pink-400";
  else if (userTalking) core = "from-emerald-400 to-cyan-400";
  else if (live) core = "from-brand-500 to-sky-400";

  return (
    <div className="relative flex h-48 w-48 items-center justify-center">
      {(live || busy) && (
        <>
          <span className={`absolute inset-0 rounded-full bg-gradient-to-br ${core} animate-orb-ring`} />
          <span
            className={`absolute inset-0 rounded-full bg-gradient-to-br ${core} animate-orb-ring [animation-delay:1.1s]`}
          />
        </>
      )}
      <div
        className={`relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br ${core} shadow-glow transition-colors duration-500 ${
          moving ? "animate-orb-pulse" : ""
        }`}
      >
        <div className="absolute inset-3 rounded-full bg-white/20 blur-md" />
        {thinking && (
          <div className="absolute inset-1 rounded-full border-2 border-white/60 border-t-transparent animate-spin-slow" />
        )}
        <div className="relative flex items-center justify-center gap-1.5">
          {live ? (
            [0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={`w-1.5 rounded-full bg-white/90 ${moving ? "animate-wave" : ""}`}
                style={{ height: moving ? undefined : 8, animationDelay: `${i * 0.12}s` }}
              />
            ))
          ) : busy ? (
            <Loader2 className="h-9 w-9 animate-spin text-white" />
          ) : status === "error" ? (
            <MicOff className="h-9 w-9 text-white" />
          ) : (
            <Mic className="h-9 w-9 text-white" />
          )}
        </div>
      </div>
    </div>
  );
}
