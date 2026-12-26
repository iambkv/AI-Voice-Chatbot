from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import Agent
from schemas import ChatRequest, ChatResponse
from services.gemini_chat import ChatError, generate_reply
from services.prompts import build_instructions, script_hint

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(payload: ChatRequest, db: Session = Depends(get_db)):
    """Free Mode: returns the agent's next reply for the conversation so far."""
    agent = db.get(Agent, payload.agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    instructions = build_instructions(agent, payload.direction, payload.customer_name)
    hint = script_hint(agent.language)
    if hint:
        instructions += "\n\n" + hint

    messages = [{"role": m.role, "text": m.text} for m in payload.messages]
    try:
        reply = await generate_reply(instructions, messages)
    except ChatError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return ChatResponse(reply=reply)
