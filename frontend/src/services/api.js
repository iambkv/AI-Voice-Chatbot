import axios from "axios";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

const http = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 20000,
});

/** Convert any axios/FastAPI error into a readable message. */
export function getErrorMessage(err, fallback = "Something went wrong") {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return err.code === "ECONNABORTED"
        ? "The request timed out. Please try again."
        : `Cannot reach the backend at ${API_BASE_URL}. Is it running?`;
    }
    const detail = err.response.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((d) => `${(d.loc || []).slice(1).join(".") || "field"}: ${d.msg}`)
        .join("; ");
    }
    return `${fallback} (HTTP ${err.response.status})`;
  }
  return err?.message || fallback;
}

export const api = {
  health: () => http.get("/health").then((r) => r.data),

  listAgents: () => http.get("/agents").then((r) => r.data),
  createAgent: (data) => http.post("/agents", data).then((r) => r.data),
  updateAgent: (id, data) => http.put(`/agents/${id}`, data).then((r) => r.data),
  deleteAgent: (id) => http.delete(`/agents/${id}`),

  createRealtimeSession: (data) =>
    http.post("/realtime/session", data).then((r) => r.data),

  chat: (data) => http.post("/chat", data, { timeout: 35000 }).then((r) => r.data),

  telephonyStatus: () => http.get("/telephony/status").then((r) => r.data),
  startPhoneCall: (data) => http.post("/telephony/calls", data).then((r) => r.data),
  getPhoneCall: (id) => http.get(`/telephony/calls/${id}`).then((r) => r.data),
  hangupPhoneCall: (id) => http.post(`/telephony/calls/${id}/hangup`).then((r) => r.data),

  createCall: (data) => http.post("/calls", data).then((r) => r.data),
  listCalls: (params) => http.get("/calls", { params }).then((r) => r.data),
  getCall: (id) => http.get(`/calls/${id}`).then((r) => r.data),
  getStats: () => http.get("/calls/stats").then((r) => r.data),
};
