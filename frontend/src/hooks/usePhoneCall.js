import { useCallback, useEffect, useRef, useState } from "react";
import { api, getErrorMessage } from "../services/api.js";

const POLL_MS = 2000;

const STATUS_TEXT = {
  queued: "Placing the call...",
  initiated: "Dialing...",
  ringing: "Ringing... pick up your phone",
  "in-progress": "Call connected",
  completed: "Call ended",
  busy: "The line was busy",
  "no-answer": "No answer",
  failed: "The call failed",
  canceled: "The call was canceled",
};

/**
 * Real phone call through Twilio. The backend runs the conversation; this hook
 * starts/ends the call and polls the call record for status and transcript.
 * Returns the same shape as the browser voice hooks.
 */
export function usePhoneCall({ onCallSaved } = {}) {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);
  const [transcript, setTranscript] = useState([]);
  const [seconds, setSeconds] = useState(0);
  const [statusText, setStatusText] = useState(null);

  const callIdRef = useRef(null);
  const pollRef = useRef(null);
  const answeredAtRef = useRef(null);
  const onSavedRef = useRef(onCallSaved);
  onSavedRef.current = onCallSaved;

  const stopPolling = () => {
    clearInterval(pollRef.current);
    pollRef.current = null;
  };

  const poll = useCallback(async () => {
    const id = callIdRef.current;
    if (!id) return;
    let call;
    try {
      call = await api.getPhoneCall(id);
    } catch {
      return; // temporary network hiccup; try again on the next tick
    }
    if (callIdRef.current !== id) return;

    setTranscript(call.transcripts || []);
    const ps = call.provider_status || "queued";
    setStatusText(STATUS_TEXT[ps] || ps);

    if (ps === "in-progress") {
      if (!answeredAtRef.current) answeredAtRef.current = Date.now();
      setStatus("connected");
      setSeconds(Math.floor((Date.now() - answeredAtRef.current) / 1000));
    }

    if (call.status !== "in_progress") {
      stopPolling();
      callIdRef.current = null;
      answeredAtRef.current = null;
      setSeconds(call.duration_seconds || 0);
      if (call.status === "failed") {
        setStatus("error");
        setError(`${STATUS_TEXT[ps] || "The call failed"}.`);
      } else {
        setStatus("idle");
      }
      onSavedRef.current?.(call);
    }
  }, []);

  const start = useCallback(
    async ({ agentId, customerName, customerPhone }) => {
      if (!["idle", "error"].includes(status)) return;
      setError(null);
      setTranscript([]);
      setSeconds(0);
      setStatus("connecting");
      setStatusText("Placing the call...");
      try {
        const call = await api.startPhoneCall({
          agent_id: agentId,
          customer_name: customerName,
          customer_phone: customerPhone,
        });
        callIdRef.current = call.id;
        pollRef.current = setInterval(poll, POLL_MS);
      } catch (err) {
        setStatus("error");
        setStatusText(null);
        setError(getErrorMessage(err, "Could not place the call"));
      }
    },
    [status, poll]
  );

  const end = useCallback(async () => {
    const id = callIdRef.current;
    if (!id) return null;
    setStatus("ending");
    setStatusText("Hanging up...");
    try {
      await api.hangupPhoneCall(id);
    } catch (err) {
      setError(getErrorMessage(err, "Could not hang up"));
    }
    // Twilio sends the final status shortly after; keep polling until it arrives.
    return null;
  }, []);

  useEffect(() => () => stopPolling(), []);

  return { status, activity: "listening", error, transcript, seconds, start, end, statusText };
}
