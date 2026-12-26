from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from database import get_db
from models import Agent, Call, Transcript
from schemas import CallCreate, CallDetail, CallOut, CallStats

router = APIRouter(prefix="/calls", tags=["calls"])


@router.get("/stats", response_model=CallStats)
def call_stats(db: Session = Depends(get_db)):
    def count(*filters):
        return db.query(func.count(Call.id)).filter(*filters).scalar() or 0

    return CallStats(
        total_calls=count(),
        inbound_calls=count(Call.direction == "inbound"),
        outbound_calls=count(Call.direction == "outbound"),
        successful_calls=count(Call.status == "completed"),
        failed_calls=count(Call.status == "failed"),
    )


@router.post("", response_model=CallDetail, status_code=201)
def create_call(payload: CallCreate, db: Session = Depends(get_db)):
    agent_name = ""
    if payload.agent_id is not None:
        agent = db.get(Agent, payload.agent_id)
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")
        agent_name = agent.name

    call = Call(
        agent_id=payload.agent_id,
        agent_name=agent_name,
        direction=payload.direction,
        status=payload.status,
        channel=payload.channel,
        customer_name=(payload.customer_name or None),
        customer_phone=(payload.customer_phone or None),
        started_at=payload.started_at,
        ended_at=payload.ended_at,
        duration_seconds=payload.duration_seconds,
    )
    call.transcripts = [
        Transcript(role=t.role, text=t.text.strip(), sequence=i)
        for i, t in enumerate(payload.transcripts)
        if t.text.strip()
    ]
    db.add(call)
    db.commit()
    db.refresh(call)
    return call


@router.get("", response_model=list[CallOut])
def list_calls(
    direction: str | None = Query(default=None, pattern="^(inbound|outbound)$"),
    status: str | None = Query(default=None, pattern="^(completed|failed|in_progress)$"),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Call)
    if direction:
        query = query.filter(Call.direction == direction)
    if status:
        query = query.filter(Call.status == status)
    return query.order_by(Call.started_at.desc(), Call.id.desc()).offset(offset).limit(limit).all()


@router.get("/{call_id}", response_model=CallDetail)
def get_call(call_id: int, db: Session = Depends(get_db)):
    call = (
        db.query(Call)
        .options(selectinload(Call.transcripts))
        .filter(Call.id == call_id)
        .first()
    )
    if not call:
        raise HTTPException(status_code=404, detail="Call not found")
    return call
