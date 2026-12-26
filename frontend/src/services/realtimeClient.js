/**
 * Thin wrapper around the browser WebRTC connection to the OpenAI Realtime API.
 *
 * Flow (GA interface):
 *  1. Backend creates an ephemeral client secret (POST /v1/realtime/client_secrets).
 *  2. Browser creates an SDP offer and POSTs it to /v1/realtime/calls using that
 *     ephemeral secret. The response body is the SDP answer.
 *  3. Mic audio goes out on a media track, AI audio comes back on a media track,
 *     and JSON events (transcripts, errors) flow over the "oai-events" data channel.
 */
const REALTIME_CALLS_URL = "https://api.openai.com/v1/realtime/calls";

export class RealtimeClient {
  constructor({ onEvent, onOpen, onClose, onError }) {
    this.onEvent = onEvent;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onError = onError;
    this.pc = null;
    this.dc = null;
    this.audioEl = null;
    this.closed = false;
  }

  async connect({ clientSecret, micStream }) {
    const pc = new RTCPeerConnection();
    this.pc = pc;

    // Remote (AI) audio is played through a detached <audio> element.
    this.audioEl = document.createElement("audio");
    this.audioEl.autoplay = true;
    pc.ontrack = (e) => {
      this.audioEl.srcObject = e.streams[0];
      this.audioEl.play().catch(() => {});
    };

    micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

    const dc = pc.createDataChannel("oai-events");
    this.dc = dc;
    dc.onopen = () => this.onOpen?.();
    dc.onclose = () => this._notifyClosed();
    dc.onmessage = (msg) => {
      try {
        this.onEvent?.(JSON.parse(msg.data));
      } catch {
        /* ignore malformed event */
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.closed) return;
      // "disconnected" is often transient and recovers on its own, so only act on "failed".
      if (pc.connectionState === "failed") {
        this.onError?.(new Error("The voice connection failed."));
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    let resp;
    try {
      resp = await fetch(REALTIME_CALLS_URL, {
        method: "POST",
        body: offer.sdp,
        headers: {
          Authorization: `Bearer ${clientSecret}`,
          "Content-Type": "application/sdp",
        },
      });
    } catch {
      throw new Error("Could not reach OpenAI to start the voice session.");
    }

    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(
        `OpenAI refused the voice connection (HTTP ${resp.status}). ${text.slice(0, 200)}`
      );
    }

    await pc.setRemoteDescription({ type: "answer", sdp: await resp.text() });
  }

  send(event) {
    if (this.dc && this.dc.readyState === "open") {
      this.dc.send(JSON.stringify(event));
      return true;
    }
    return false;
  }

  _notifyClosed() {
    if (!this.closed) this.onClose?.();
  }

  close() {
    this.closed = true;
    try {
      this.dc?.close();
    } catch {
      /* noop */
    }
    try {
      this.pc?.getSenders().forEach((s) => s.track?.stop());
      this.pc?.close();
    } catch {
      /* noop */
    }
    if (this.audioEl) {
      this.audioEl.srcObject = null;
      this.audioEl = null;
    }
    this.dc = null;
    this.pc = null;
  }
}
