import { useCallback, useEffect, useRef, useState } from "react";
import { api, getErrorMessage } from "../services/api.js";
import { RealtimeClient } from "../services/realtimeClient.js";

function describeMicError(err) {
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone permission was denied. Allow microphone access in your browser's site settings and try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No microphone was found. Connect a microphone and try again.";
    case "NotReadableError":
      return "The microphone is in use by another application.";
    default:
      return err?.message || "Could not access the microphone.";
  }
}

/**
 * Manages one browser voice conversation with the OpenAI Realtime API.
 *
 * status:   idle | requesting-mic | connecting | connected | ending | error
 * activity: listening | user-speaking | thinking | ai-speaking (while connected)
 */
export function useRealtimeVoice({ onCallSaved } = {}) {
  const [status, setStatus] = useState("idle");
  const [activity, setActivity] = useState("listening");
  const [error, setError] = useState(null);
  const [transcript, setTranscript] = useState([]);
  const [seconds, setSeconds] = useState(0);

  const clientRef = useRef(null);
  const micRef = useRef(null);
  const timerRef = useRef(null);
  const transcriptRef = useRef([]);
  const metaRef = useRef(null);
  const startedAtRef = useRef(null);
  const connectedRef = useRef(false);
  const finalizingRef = useRef(false);

  const updateTranscript = useCallback((fn) => {
    transcriptRef.current = fn(transcriptRef.current);
    setTranscript(transcriptRef.current);
  }, []);

  const upsert = useCallback(
    (id, role, patch) => {
      updateTranscript((items) => {
        const idx = items.findIndex((i) => i.id === id);
        if (idx === -1) {
          return [...items, { id, role, text: "", pending: false, ...patch(null) }];
        }
        const next = items.slice();
        next[idx] = { ...next[idx], ...patch(next[idx]) };
        return next;
      });
    },
    [updateTranscript]
  );

  const handleEvent = useCallback(
    (event) => {
      switch (event.type) {
        case "input_audio_buffer.speech_started":
          setActivity("user-speaking");
          break;
        case "input_audio_buffer.speech_stopped":
          setActivity("thinking");
          break;
        case "input_audio_buffer.committed":
          // Placeholder keeps the user's turn ahead of the AI reply in the list.
          upsert(event.item_id, "user", () => ({ pending: true }));
          break;
        case "conversation.item.input_audio_transcription.completed":
          upsert(event.item_id, "user", () => ({
            text: (event.transcript || "").trim(),
            pending: false,
          }));
          break;
        case "response.created":
          setActivity("ai-speaking");
          break;
        case "response.output_audio_transcript.delta":
          upsert(event.item_id, "assistant", (cur) => ({
            text: (cur?.text || "") + (event.delta || ""),
          }));
          break;
        case "response.output_audio_transcript.done":
          upsert(event.item_id, "assistant", () => ({
            text: (event.transcript || "").trim(),
          }));
          break;
        case "response.done":
          setActivity("listening");
          break;
        case "error":
          setError(event.error?.message || "The voice session reported an error.");
          break;
        default:
          break;
      }
    },
    [upsert]
  );

  const stopTimer = () => {
    clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const releaseResources = useCallback(() => {
    stopTimer();
    clientRef.current?.close();
    clientRef.current = null;
    micRef.current?.getTracks().forEach((t) => t.stop());
    micRef.current = null;
  }, []);

  /** Close everything and persist the call. */
  const finalize = useCallback(
    async (finalStatus) => {
      if (finalizingRef.current) return null;
      finalizingRef.current = true;

      const meta = metaRef.current;
      const startedAt = startedAtRef.current;
      releaseResources();

      let saved = null;
      if (meta && startedAt) {
        const endedAt = new Date();
        const messages = transcriptRef.current
          .filter((m) => m.text)
          .map((m) => ({ role: m.role, text: m.text }));
        try {
          saved = await api.createCall({
            agent_id: meta.agentId,
            direction: meta.direction,
            status: finalStatus,
            channel: "browser",
            customer_name: meta.customerName || null,
            customer_phone: meta.customerPhone || null,
            started_at: startedAt.toISOString(),
            ended_at: endedAt.toISOString(),
            duration_seconds: Math.round((endedAt - startedAt) / 1000),
            transcripts: messages,
          });
          onCallSaved?.(saved);
        } catch (err) {
          setError(`Call ended but could not be saved: ${getErrorMessage(err)}`);
        }
      }
      metaRef.current = null;
      startedAtRef.current = null;
      connectedRef.current = false;
      return saved;
    },
    [releaseResources, onCallSaved]
  );

  const fail = useCallback(
    async (message) => {
      setError(message);
      setStatus("error");
      // Only record a call if we got as far as creating a voice session.
      if (metaRef.current) {
        await finalize("failed");
      } else {
        releaseResources();
      }
      finalizingRef.current = false;
    },
    [finalize, releaseResources]
  );

  const start = useCallback(
    async ({ agentId, direction = "inbound", customerName, customerPhone }) => {
      if (!["idle", "error"].includes(status)) return;

      setError(null);
      setTranscript([]);
      transcriptRef.current = [];
      setSeconds(0);
      setActivity("listening");
      finalizingRef.current = false;
      connectedRef.current = false;
      metaRef.current = null;

      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
        setStatus("error");
        setError(
          "This browser does not support microphone access or WebRTC. Use a recent Chrome, Edge or Safari on https or localhost."
        );
        return;
      }

      // 1. Microphone permission
      setStatus("requesting-mic");
      let mic;
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        setStatus("error");
        setError(describeMicError(err));
        return;
      }
      micRef.current = mic;

      // 2. Ephemeral credential from our backend
      setStatus("connecting");
      let session;
      try {
        session = await api.createRealtimeSession({
          agent_id: agentId,
          direction,
          customer_name: customerName || null,
        });
      } catch (err) {
        releaseResources();
        setStatus("error");
        setError(getErrorMessage(err, "Could not create a voice session"));
        return;
      }

      metaRef.current = { agentId, direction, customerName, customerPhone };
      startedAtRef.current = new Date();

      // 3. WebRTC connection to OpenAI
      const client = new RealtimeClient({
        onEvent: handleEvent,
        onOpen: () => {
          connectedRef.current = true;
          setStatus("connected");
          timerRef.current = setInterval(() => {
            setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
          }, 1000);
          // Have the agent speak its welcome message first.
          const welcome = session.welcome_message?.trim();
          client.send({
            type: "response.create",
            response: {
              instructions: welcome
                ? `Greet the caller now by saying exactly this: "${welcome}"`
                : "Greet the caller briefly and ask how you can help.",
            },
          });
        },
        onClose: () => {
          if (connectedRef.current && !finalizingRef.current) {
            fail("The voice connection closed unexpectedly.");
          }
        },
        onError: (err) => {
          if (!finalizingRef.current) fail(err.message);
        },
      });
      clientRef.current = client;

      try {
        await client.connect({ clientSecret: session.client_secret, micStream: mic });
      } catch (err) {
        await fail(err.message || "Could not connect to the voice service.");
      }
    },
    [status, handleEvent, fail, releaseResources]
  );

  const end = useCallback(async () => {
    if (!["connecting", "connected"].includes(status)) return null;
    setStatus("ending");
    const saved = await finalize(connectedRef.current ? "completed" : "failed");
    setStatus("idle");
    setActivity("listening");
    return saved;
  }, [status, finalize]);

  // Release the microphone and connection if the page unmounts mid-call.
  useEffect(() => {
    return () => {
      finalizingRef.current = true;
      releaseResources();
    };
  }, [releaseResources]);

  return { status, activity, error, transcript, seconds, start, end };
}
