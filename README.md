# AI Voice Agent (MVP)

Browser-based AI voice agent with inbound and outbound demo modes, built on the OpenAI Realtime API over WebRTC.

- Frontend: React, Vite, React Router, Tailwind CSS, Axios, Lucide (JavaScript only)
- Backend: FastAPI, SQLAlchemy, SQLite
- Voice: OpenAI Realtime API (GA) with WebRTC

Outbound mode is a simulation using your microphone and speaker. No real phone call is placed. Twilio and Exotel are planned for the next phase (provider interface in `backend/services/telephony.py`).

## Project structure

```
backend/
  main.py            FastAPI app, CORS, startup (creates tables, seeds "Rahul AI Assistant")
  config.py          Environment settings
  database.py        SQLAlchemy engine/session
  models.py          agents, calls, transcripts tables
  schemas.py         Pydantic request/response models and validation
  routes/            agents.py, calls.py, realtime.py
  services/          openai_realtime.py (ephemeral keys), prompts.py, telephony.py
  requirements.txt
  .env.example
frontend/
  src/
    components/      StatCard, StatusBadge, CallsTable, TranscriptView, VoiceConsole, ToastProvider, ...
    pages/           Dashboard, AgentBuilder, InboundAgent, OutboundAgent, CallHistory, Settings
    layouts/         DashboardLayout (sidebar)
    services/        api.js (Axios), realtimeClient.js (WebRTC)
    hooks/           useRealtimeVoice.js, useAgents.js
    App.jsx  main.jsx  index.css
```

## Free Mode (no OpenAI cost)

Choose **Free Mode** on the Inbound/Outbound pages (it is the default).

- Speech-to-text: browser Web Speech API (Chrome or Edge, free)
- Agent reply: `POST /api/chat`, which calls the Google Gemini free tier
- Text-to-speech: browser `speechSynthesis` (free)

Set `GEMINI_API_KEY` in `backend/.env` (free key from https://aistudio.google.com/apikey) and restart the backend. Free Mode is turn-based: speak after the agent finishes talking. The free tier has per-minute and per-day limits.

**Premium** mode uses the OpenAI Realtime flow below (paid, lower latency, natural interruptions).

## Real phone calls (Twilio)

Outbound page > **Real Phone Call**: Twilio dials the number and the AI talks on the phone.

How it works: Twilio `<Gather input="speech">` converts the caller's speech to text, Gemini writes the reply, Twilio `<Say>` (voice `Polly.Aditi`, Hindi + Indian English) speaks it. Each turn is saved, and the page polls the call to show the live transcript and status.

Setup:
1. Create a free trial at https://www.twilio.com/try-twilio. Get a Twilio phone number.
2. Verify your own mobile number in Twilio Console > Phone Numbers > Verified Caller IDs (trial accounts can only call verified numbers).
3. Twilio Console > Voice > Settings > Geo permissions: enable India (or your country).
4. Install ngrok (https://ngrok.com/download), run `ngrok http 8000`, and copy the `https://...` URL.
5. In `backend/.env` set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` (e.g. `+15551234567`), `PUBLIC_BASE_URL` (the ngrok URL), and `GEMINI_API_KEY`. Restart the backend.
6. Settings page should show "Real phone calls (Twilio): Configured". Enter your number with country code and click **Call Now**.

Notes: on a trial account Twilio first plays a short trial message and asks you to press a key. The free ngrok URL changes every time ngrok restarts; update `PUBLIC_BASE_URL` and restart the backend. Webhooks are verified with the `X-Twilio-Signature` header. Only call numbers you own or have consent to call.

Endpoints: `GET /api/telephony/status`, `POST /api/telephony/calls`, `POST /api/telephony/calls/{id}/hangup`, and Twilio webhooks under `/api/telephony/twilio/` (`voice`, `gather`, `status`).

## How the voice flow works

1. The browser asks the backend `POST /api/realtime/session` with the agent id.
2. The backend calls `POST https://api.openai.com/v1/realtime/client_secrets` with the permanent key and returns only a short-lived `ek_...` secret.
3. The browser captures the microphone, creates an SDP offer and sends it to `POST https://api.openai.com/v1/realtime/calls` using the ephemeral secret.
4. AI audio plays from the returned media track. Transcript events arrive on the `oai-events` data channel.
5. When the call ends, the browser saves it (with transcript) via `POST /api/calls`.

## Setup

Requirements: Python 3.10+, Node.js 18+, an OpenAI API key with Realtime access.

### Backend (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env      # then edit .env and set OPENAI_API_KEY
uvicorn main:app --reload --port 8000
```

macOS/Linux: `source .venv/bin/activate` and `cp .env.example .env`.

API docs: http://localhost:8000/docs

### Frontend

```powershell
cd frontend
npm install
copy .env.example .env      # VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Open http://localhost:5173.

## Environment variables

Backend (`backend/.env`):

| Variable | Purpose | Default |
|---|---|---|
| `OPENAI_API_KEY` | Permanent key, server only | required |
| `REALTIME_MODEL` | Realtime model | `gpt-realtime` |
| `TRANSCRIBE_MODEL` | Caller speech transcription model | `gpt-4o-mini-transcribe` |
| `CLIENT_SECRET_TTL_SECONDS` | Ephemeral key lifetime | `600` |
| `DATABASE_URL` | SQLite path | `sqlite:///./voice_agent.db` |
| `CORS_ORIGINS` | Allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |

Frontend (`frontend/.env`): `VITE_API_BASE_URL`. Never put an OpenAI key here.

## API

| Method | Path |
|---|---|
| GET/POST | `/api/agents` |
| PUT/DELETE | `/api/agents/{id}` |
| POST | `/api/realtime/session` |
| GET/POST | `/api/calls` |
| GET | `/api/calls/{id}` |
| GET | `/api/calls/stats`, `/api/health` (extra, used by Dashboard/Settings) |

## Testing

1. Open **Settings**. Backend should show Reachable and "Configured on server". Click **Test microphone** and allow access.
2. **AI Agent Builder**: confirm "Rahul AI Assistant" exists. Edit the welcome message, save, and check the toast. Create a new agent, then delete it.
3. **Inbound Voice Agent**: click **Start Conversation**, allow the microphone. Status goes Connecting, then Connected. The agent speaks its welcome message. Speak in English or Hindi and watch the live transcript. Click **End Conversation**.
4. **Outbound Voice Agent**: leave the fields empty and click **Start Demo Call** to see validation. Enter a name and phone (for example `+91 98765 43210`), start the demo call, talk to the agent as the customer, then **End Call**.
5. **Call History** and **Dashboard**: both calls appear. Click a row to read the transcript. Counts update.
6. Error handling: block the microphone in the browser and start a call (clear message). Stop the backend (toast says it cannot reach the backend). Remove `OPENAI_API_KEY` (session endpoint returns a 503 message).

Use headphones to avoid the agent hearing itself. Microphone access needs `localhost` or https.

## Notes

- Add authentication and rate limiting to `/api/realtime/session` before exposing the backend publicly. It issues billable credentials.
- If your account does not have access to the default model, set `REALTIME_MODEL` in `backend/.env`.



#Start Application:

  React: npm run dev

  Python: uvicorn main:app --reload --port 8000

  CloudeFlare: .\cloudflared.exe tunnel --url http://localhost:8000
