"""Real phone calls through Twilio.

Flow:
  1. Frontend: POST /api/telephony/calls  -> Twilio dials the number.
  2. Callee answers -> Twilio POSTs /twilio/voice: we speak the welcome message
     and start a speech <Gather>.
  3. Caller speaks -> Twilio POSTs /twilio/gather with SpeechResult: we save it,
     ask Gemini for a reply, speak it and gather again (loop).
  4. Twilio POSTs /twilio/status on ringing/answered/completed: we update the call.
  The frontend polls GET /api/calls/{id} to show status and the live transcript.
"""
import logging
from datetime import datetime, timezone
from urllib.parse import parse_qsl
from xml.sax.saxutils import escape, quoteattr

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from config import settings
from database import get_db
from models import Agent, Call, Transcript
from schemas import CallDetail, PhoneCallRequest
from services.gemini_chat import ChatError, generate_reply
from services.prompts import build_instructions
from services.telephony import (
    PROVIDERS,
    TelephonyError,
    twilio_missing_settings,
    twilio_signature_valid,
    webhook_url,
)

logger = logging.getLogger("voice_agent.telephony")
router = APIRouter(prefix="/telephony", tags=["telephony"])

# Amazon Polly "Aditi" speaks both Hindi and Indian English.
TWILIO_VOICE = "Polly.Aditi"
GATHER_LANG = {"Hindi": "hi-IN", "Hinglish": "hi-IN", "English": "en-IN"}
MAX_SILENT_TURNS = 3
TERMINAL_FAILED = {"busy", "no-answer", "failed", "canceled"}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ---------- TwiML helpers ----------
def _twiml(body: str) -> Response:
    xml = f'<?xml version="1.0" encoding="UTF-8"?><Response>{body}</Response>'
    return Response(content=xml, media_type="application/xml")


def _say(text: str) -> str:
    return f'<Say voice="{TWILIO_VOICE}">{escape(text)}</Say>'


def _gather(call_id: int, language: str, prompt: str = "", silence: int = 0) -> str:
    action = webhook_url(f"gather?call_id={call_id}&silence={silence}")
    lang = GATHER_LANG.get(language, "en-IN")
    return (
        f'<Gather input="speech" action={quoteattr(action)} method="POST" '
                # Wait 2 s of silence before ending the caller's turn ("auto" cuts
        # English speech off at the first short pause).
        f'language="{lang}" speechTimeout="2" timeout="6" actionOnEmptyResult="true">'
        f"{prompt}</Gather>"
        # If the Gather ends without calling the action URL, keep the call alive
        # instead of letting Twilio hang up at the end of the document.
        f'<Redirect method="POST">{escape(action)}</Redirect>'
    )


def _sorry(language: str) -> str:
    if language == "English":
        return "Sorry, I had a small problem. Could you say that again?"
    return "Maaf kijiye, ek second dikkat aa gayi. Kya aap phir se bol sakte hain?"


# ---------- Webhook security ----------
async def _twilio_params(request: Request) -> dict[str, str]:
    """Parse Twilio's form body and verify the X-Twilio-Signature header."""
    raw = (await request.body()).decode()
    params = dict(parse_qsl(raw, keep_blank_values=True))
    if settings.twilio_validate_signature:
        # Twilio signs the public URL it called (ngrok), not the local one.
        url = settings.public_base_url + request.url.path
        if request.url.query:
            url += "?" + request.url.query
        if not twilio_signature_valid(url, params, request.headers.get("X-Twilio-Signature", "")):
            logger.warning(
                "Rejected webhook with invalid Twilio signature: %s. Check that PUBLIC_BASE_URL "
                "matches the tunnel URL and TWILIO_AUTH_TOKEN is current.",
                url,
            )
            raise HTTPException(status_code=403, detail="Invalid Twilio signature")
    return params


def _add_transcript(db: Session, call: Call, role: str, text: str) -> None:
    seq = len(call.transcripts)
    call.transcripts.append(Transcript(role=role, text=text[:10000], sequence=seq))


# ---------- App API ----------
@router.get("/status")
def telephony_status():
    missing = twilio_missing_settings()
    return {
        "provider": "twilio",
        "configured": not missing,
        "missing": missing,
        "from_number": settings.twilio_phone_number or None,
    }


@router.post("/calls", response_model=CallDetail, status_code=201)
async def start_phone_call(payload: PhoneCallRequest, db: Session = Depends(get_db)):
    missing = twilio_missing_settings()
    if missing:
        raise HTTPException(
            status_code=503,
            detail="Real calling is not set up. Add to backend/.env: " + ", ".join(missing),
        )
    agent = db.get(Agent, payload.agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    call = Call(
        agent_id=agent.id,
        agent_name=agent.name,
        direction="outbound",
        status="in_progress",
        channel="twilio",
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        started_at=_utcnow(),
        provider_status="queued",
    )
    db.add(call)
    db.commit()
    db.refresh(call)

    try:
        call.provider_call_id = await PROVIDERS["twilio"].start_outbound_call(
            payload.customer_phone, call.id
        )
    except TelephonyError as exc:
        call.status = "failed"
        call.provider_status = "failed"
        call.ended_at = _utcnow()
        db.commit()
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    db.commit()
    db.refresh(call)
    return call


def _apply_status(call: Call, status: str, duration: str | int | None) -> None:
    """Map a Twilio CallStatus onto our call record."""
    if not status:
        return
    call.provider_status = status
    if call.status != "in_progress":
        return
    if status == "completed":
        call.status = "completed"
        call.ended_at = _utcnow()
        call.duration_seconds = int(duration or 0)
    elif status in TERMINAL_FAILED:
        call.status = "failed"
        call.ended_at = _utcnow()


@router.get("/calls/{call_id}", response_model=CallDetail)
async def get_phone_call(call_id: int, db: Session = Depends(get_db)):
    """Call record plus the latest status fetched from Twilio (used for polling)."""
    call = db.get(Call, call_id)
    if not call or call.channel != "twilio":
        raise HTTPException(status_code=404, detail="Phone call not found")
    if call.provider_call_id and call.status == "in_progress":
        try:
            info = await PROVIDERS["twilio"].fetch_call(call.provider_call_id)
            _apply_status(call, info.get("status", ""), info.get("duration"))
            db.commit()
        except TelephonyError as exc:
            logger.warning("Status lookup failed for call %s: %s", call.id, exc.message)
    db.refresh(call)
    return call


@router.post("/calls/{call_id}/hangup", response_model=CallDetail)
async def hangup_phone_call(call_id: int, db: Session = Depends(get_db)):
    call = db.get(Call, call_id)
    if not call or call.channel != "twilio":
        raise HTTPException(status_code=404, detail="Phone call not found")
    if call.provider_call_id and call.status == "in_progress":
        try:
            await PROVIDERS["twilio"].end_call(call.provider_call_id)
        except TelephonyError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    db.refresh(call)
    return call


# ---------- Twilio webhooks ----------
@router.post("/twilio/voice")
async def twilio_voice(request: Request, call_id: int, db: Session = Depends(get_db)):
    """Callee answered: speak the welcome message and start listening."""
    await _twilio_params(request)
    logger.info("Twilio answered call %s, sending welcome message", call_id)
    call = db.get(Call, call_id)
    agent = db.get(Agent, call.agent_id) if call and call.agent_id else None
    if not call or not agent:
        return _twiml(_say("Sorry, this call is not available.") + "<Hangup/>")

    welcome = (agent.welcome_message or "").strip() or (
        f"Hello, this is {agent.name}, an AI assistant. How can I help you today?"
    )
    _add_transcript(db, call, "assistant", welcome)
    call.provider_status = "in-progress"
    db.commit()
    return _twiml(_gather(call.id, agent.language, _say(welcome)))


@router.post("/twilio/gather")
async def twilio_gather(
    request: Request, call_id: int, silence: int = 0, db: Session = Depends(get_db)
):
    """Caller finished speaking (or stayed silent): reply with Gemini and listen again."""
    params = await _twilio_params(request)
    call = db.get(Call, call_id)
    agent = db.get(Agent, call.agent_id) if call and call.agent_id else None
    if not call or not agent:
        return _twiml(_say("Sorry, something went wrong. Goodbye.") + "<Hangup/>")

    speech = (params.get("SpeechResult") or "").strip()
    logger.info("Call %s heard: %r (silence=%s)", call_id, speech, silence)
    if not speech:
        if silence + 1 >= MAX_SILENT_TURNS:
            bye = "Lagta hai abhi baat nahi ho pa rahi. Dhanyavaad, goodbye!" if agent.language != "English" else "I can't hear you, so I'll end the call now. Goodbye!"
            _add_transcript(db, call, "assistant", bye)
            db.commit()
            return _twiml(_say(bye) + "<Hangup/>")
        prompt = "Kya aap mujhe sun pa rahe hain?" if agent.language != "English" else "Are you still there?"
        return _twiml(_gather(call.id, agent.language, _say(prompt), silence + 1))

    _add_transcript(db, call, "user", speech)
    db.commit()

    instructions = build_instructions(agent, "outbound", call.customer_name, channel="phone")
    history = [{"role": t.role, "text": t.text} for t in call.transcripts][-40:]
    try:
        reply = await generate_reply(instructions, history)
    except ChatError as exc:
        logger.error("Gemini failed during phone call %s: %s", call.id, exc.message)
        reply = _sorry(agent.language)
    except Exception:  # never let an unexpected error hang up the call
        logger.exception("Unexpected error replying on phone call %s", call.id)
        reply = _sorry(agent.language)

    _add_transcript(db, call, "assistant", reply)
    db.commit()
    return _twiml(_gather(call.id, agent.language, _say(reply)))


@router.post("/twilio/status")
async def twilio_status(request: Request, call_id: int, db: Session = Depends(get_db)):
    """Call lifecycle updates from Twilio."""
    params = await _twilio_params(request)
    call = db.get(Call, call_id)
    if not call:
        return Response(status_code=204)

    _apply_status(call, params.get("CallStatus", ""), params.get("CallDuration"))
    db.commit()
    return Response(status_code=204)
