from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from config import settings
from database import get_db
from models import Agent
from schemas import RealtimeSessionRequest, RealtimeSessionResponse
from services.openai_realtime import RealtimeError, create_client_secret
from services.prompts import build_instructions

router = APIRouter(prefix="/realtime", tags=["realtime"])


@router.post("/session", response_model=RealtimeSessionResponse)
async def create_realtime_session(
    payload: RealtimeSessionRequest, db: Session = Depends(get_db)
):
    """Returns an ephemeral client secret the browser uses to open a WebRTC session."""
    agent = db.get(Agent, payload.agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    instructions = build_instructions(agent, payload.direction, payload.customer_name)
    try:
        secret = await create_client_secret(instructions, agent.voice)
    except RealtimeError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return RealtimeSessionResponse(
        client_secret=secret["value"],
        expires_at=secret["expires_at"],
        model=settings.realtime_model,
        voice=agent.voice,
        agent_id=agent.id,
        agent_name=agent.name,
        welcome_message=agent.welcome_message or "",
    )
