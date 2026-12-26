import { useCallback, useEffect, useRef, useState } from "react";
import { api, getErrorMessage } from "../services/api.js";

/**
 * Free Mode voice conversation.
 *  - Speech-to-text: browser Web Speech API (free, Chrome/Edge)
 *  - Agent reply:    backend /api/chat -> Google Gemini free tier
 *  - Text-to-speech: browser speechSynthesis (free)
 *
 * Returns the same shape as useRealtimeVoice so pages can swap between them.
 */

const RECOGNITION_LANG = { Hindi: "hi-IN", Hinglish: "hi-IN", English: "en-IN" };
const SPEECH_LANGS = {
  Hindi: ["hi-IN", "hi"],
  Hinglish: ["hi-IN", "en-IN", "hi"],
  English: ["en-IN", "en-GB", "en-US", "en"],
};

// How long the caller must stay quiet before their turn is sent to the agent.
const SILENCE_MS = 1500;

const SpeechRecognitionImpl =
  typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

export const freeVoiceSupported = Boolean(
  SpeechRecognitionImpl && typeof window !== "undefined" && window.speechSynthesis
);

function pickVoice(language) {
  const voices = window.speechSynthesis.getVoices();
  for (const lang of SPEECH_LANGS[language] || SPEECH_LANGS.English) {
    const prefix = lang.toLowerCase();
    const matches = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(prefix));
    if (matches.length) {
      // Prefer Google/online voices, they sound more natural.
      return matches.find((v) => /google|online|natural/i.test(v.name)) || matches[0];
    }
  }
  return null;
}

function micErrorMessage(err) {
  if (err?.name === "NotAllowedError" || err?.name === "SecurityError") {
    return "Microphone permission was denied. Allow microphone access in your browser's site settings and try again.";
  }
  if (err?.name === "NotFoundError") return "No microphone was found. Connect a microphone and try again.";
  if (err?.name === "NotReadableError") return "The microphone is in use by another application.";
  return err?.message || "Could not access the microphone.";
}

export function useFreeVoice({ onCallSaved } = {}) {
  const [status, setStatus] = useState("idle");
  const [activity, setActivity] = useState("listening");
  const [error, setError] = useState(null);
  const [transcript, setTranscript] = useState([]);
  const [seconds, setSeconds] = useState(0);

  const activeRef = useRef(false);
  const busyRef = useRef(false); // true while thinking or speaking
  const recognitionRef = useRef(null);
  const timerRef = useRef(null);
  const transcriptRef = useRef([]);
  const metaRef = useRef(null);
  const startedAtRef = useRef(null);
  const nextIdRef = useRef(0);
  const turnTextRef = useRef(""); // words from finished recognition sessions this turn
  const sessionTextRef = useRef(""); // words from the current recognition session
  const silenceTimerRef = useRef(null);

  const addMessage = useCallback((role, text) => {
    const item = { id: `m${nextIdRef.current++}`, role, text };
    transcriptRef.current = [...transcriptRef.current, item];
    setTranscript(transcriptRef.current);
  }, []);

  const stopRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      try {
        rec.abort();
      } catch {
        /* noop */
      }
    }
  }, []);

  const releaseAll = useCallback(() => {
    activeRef.current = false;
    busyRef.current = false;
    clearInterval(timerRef.current);
    timerRef.current = null;
    clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;
    turnTextRef.current = "";
    sessionTextRef.current = "";
    stopRecognition();
    window.speechSynthesis?.cancel();
  }, [stopRecognition]);

  const saveCall = useCallback(
    async (finalStatus) => {
      const meta = metaRef.current;
      const startedAt = startedAtRef.current;
      metaRef.current = null;
      startedAtRef.current = null;
      if (!meta || !startedAt) return null;

      const endedAt = new Date();
      try {
        const saved = await api.createCall({
          agent_id: meta.agentId,
          direction: meta.direction,
          status: finalStatus,
          channel: "browser",
          customer_name: meta.customerName || null,
          customer_phone: meta.customerPhone || null,
          started_at: startedAt.toISOString(),
          ended_at: endedAt.toISOString(),
          duration_seconds: Math.round((endedAt - startedAt) / 1000),
          transcripts: transcriptRef.current.map((m) => ({ role: m.role, text: m.text })),
        });
        onCallSaved?.(saved);
        return saved;
      } catch (err) {
        setError(`Call ended but could not be saved: ${getErrorMessage(err)}`);
        return null;
      }
    },
    [onCallSaved]
  );

  const fail = useCallback(
    async (message) => {
      releaseAll();
      setError(message);
      setStatus("error");
      await saveCall("failed");
    },
    [releaseAll, saveCall]
  );

  // Forward declarations through refs so the callbacks can call each other.
  const listenRef = useRef(() => {});
  const speakRef = useRef(() => Promise.resolve());

  speakRef.current = (text) =>
    new Promise((resolve) => {
      if (!activeRef.current) return resolve();
      const synth = window.speechSynthesis;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const language = metaRef.current?.language || "English";
      const voice = pickVoice(language);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = RECOGNITION_LANG[language] || "en-IN";
      }
      utter.rate = 1;
      // Chrome sometimes never fires onend; fall back to a length-based timeout.
      const fallback = setTimeout(resolve, Math.min(30000, 2500 + text.length * 90));
      const done = () => {
        clearTimeout(fallback);
        resolve();
      };
      utter.onend = done;
      utter.onerror = done;
      setActivity("ai-speaking");
      synth.speak(utter);
    });

  const respond = useCallback(
    async (userText) => {
      busyRef.current = true;
      stopRecognition();
      addMessage("user", userText);
      setActivity("thinking");

      const meta = metaRef.current;
      let reply;
      try {
        const res = await api.chat({
          agent_id: meta.agentId,
          direction: meta.direction,
          customer_name: meta.customerName || null,
          messages: transcriptRef.current.slice(-40).map((m) => ({ role: m.role, text: m.text })),
        });
        reply = res.reply;
      } catch (err) {
        if (!activeRef.current) return;
        const msg = getErrorMessage(err, "The agent could not reply");
        // Rate limits are temporary: tell the user and keep the call open.
        if (err?.response?.status === 429) {
          setError(msg);
          busyRef.current = false;
          listenRef.current();
          return;
        }
        await fail(msg);
        return;
      }
      if (!activeRef.current) return;
      addMessage("assistant", reply);
      await speakRef.current(reply);
      busyRef.current = false;
      if (activeRef.current) listenRef.current();
    },
    [addMessage, fail, stopRecognition]
  );

  /** Send everything the caller said this turn to the agent. */
  const finishTurn = () => {
    clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;
    const text = `${turnTextRef.current} ${sessionTextRef.current}`.replace(/\s+/g, " ").trim();
    turnTextRef.current = "";
    sessionTextRef.current = "";
    if (text && activeRef.current && !busyRef.current) {
      setError(null);
      respond(text);
    }
  };

  listenRef.current = () => {
    if (!activeRef.current || busyRef.current) return;
    stopRecognition();

    // Keep listening continuously and decide ourselves when the caller has
    // finished: only after SILENCE_MS without new words. Chrome's own
    // end-of-sentence detection cuts English speech off after 1-2 words.
    const rec = new SpeechRecognitionImpl();
    rec.lang = RECOGNITION_LANG[metaRef.current?.language] || "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (e) => {
      // e.results holds every phrase of this recognition session so far.
      const text = Array.from(e.results)
        .map((r) => r[0]?.transcript || "")
        .join(" ")
        .trim();
      sessionTextRef.current = text;
      if (!text) return;
      setActivity("user-speaking");
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(finishTurn, SILENCE_MS);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        fail("Microphone permission was denied. Allow microphone access and try again.");
      } else if (e.error === "network") {
        fail("Browser speech recognition needs an internet connection. Use Google Chrome or Microsoft Edge.");
      } else if (e.error === "audio-capture") {
        fail("No microphone was found. Connect a microphone and try again.");
      }
      // "no-speech" and "aborted" are normal; onend restarts listening.
    };
    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;
      // Chrome sometimes ends a session on its own. Keep what was heard so far
      // and resume listening; the silence timer still decides when to reply.
      if (sessionTextRef.current) {
        turnTextRef.current = `${turnTextRef.current} ${sessionTextRef.current}`.trim();
        sessionTextRef.current = "";
      }
      if (activeRef.current && !busyRef.current) {
        setTimeout(() => listenRef.current(), 250);
      }
    };

    recognitionRef.current = rec;
    setActivity("listening");
    try {
      rec.start();
    } catch {
      setTimeout(() => listenRef.current(), 500);
    }
  };

  const start = useCallback(
    async ({ agentId, agent, direction = "inbound", customerName, customerPhone }) => {
      if (!["idle", "error"].includes(status)) return;
      setError(null);
      setTranscript([]);
      transcriptRef.current = [];
      setSeconds(0);
      setActivity("listening");

      if (!freeVoiceSupported) {
        setStatus("error");
        setError("Free Mode needs Google Chrome or Microsoft Edge (browser speech recognition).");
        return;
      }

      // Ask for microphone permission up front so the user gets a clear prompt.
      setStatus("requesting-mic");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (err) {
        setStatus("error");
        setError(micErrorMessage(err));
        return;
      }

      metaRef.current = {
        agentId,
        direction,
        customerName,
        customerPhone,
        language: agent?.language || "English",
      };
      startedAtRef.current = new Date();
      activeRef.current = true;
      setStatus("connected");
      timerRef.current = setInterval(() => {
        if (startedAtRef.current) {
          setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
        }
      }, 1000);

      const welcome = agent?.welcome_message?.trim();
      if (welcome) {
        busyRef.current = true;
        addMessage("assistant", welcome);
        await speakRef.current(welcome);
        busyRef.current = false;
      }
      listenRef.current();
    },
    [status, addMessage]
  );

  const end = useCallback(async () => {
    if (status !== "connected") return null;
    setStatus("ending");
    releaseAll();
    const saved = await saveCall("completed");
    setStatus("idle");
    setActivity("listening");
    return saved;
  }, [status, releaseAll, saveCall]);

  // Load the voice list early (Chrome loads it asynchronously).
  useEffect(() => {
    if (window.speechSynthesis) window.speechSynthesis.getVoices();
    return () => releaseAll();
  }, [releaseAll]);

  return { status, activity, error, transcript, seconds, start, end };
}
