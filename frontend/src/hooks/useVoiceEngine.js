import { useFreeVoice } from "./useFreeVoice.js";
import { usePhoneCall } from "./usePhoneCall.js";
import { useRealtimeVoice } from "./useRealtimeVoice.js";
import { useVoiceMode } from "./useVoiceMode.js";

const BROWSER_MODES = ["free", "premium"];

/**
 * Picks the voice engine:
 *  free    - browser speech + Gemini
 *  premium - OpenAI Realtime over WebRTC
 *  phone   - real phone call through Twilio (only when allowed, e.g. Outbound page)
 */
export function useVoiceEngine(options, { modes = BROWSER_MODES } = {}) {
  const [stored, setMode] = useVoiceMode();
  const mode = modes.includes(stored) ? stored : "free";
  const free = useFreeVoice(options);
  const premium = useRealtimeVoice(options);
  const phone = usePhoneCall(options);
  const voice = mode === "phone" ? phone : mode === "premium" ? premium : free;
  return { mode, setMode, voice };
}
