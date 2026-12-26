import { useEffect, useState } from "react";

const KEY = "voice-mode";

/** "free" = browser voice + Gemini, "premium" = OpenAI Realtime. Remembered in localStorage. */
export function useVoiceMode() {
  const [mode, setMode] = useState(() => localStorage.getItem(KEY) || "free");
  useEffect(() => {
    localStorage.setItem(KEY, mode);
  }, [mode]);
  return [mode, setMode];
}
