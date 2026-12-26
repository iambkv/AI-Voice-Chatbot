import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

import models  # noqa: F401  (registers tables)
from config import settings
from database import Base, SessionLocal, engine
from models import Agent
from routes import agents, calls, chat, realtime, telephony
from services.telephony import twilio_missing_settings

logging.basicConfig(level=logging.INFO)

DEFAULT_AGENT = {
    "name": "Rahul AI Assistant",
    "description": "Friendly Hinglish-speaking assistant for customer support and sales demos.",
    "system_prompt": (
        "You are Rahul, a polite and helpful AI voice assistant for a company's customer "
        "support and sales team. Help callers with product questions, appointments and "
        "general enquiries. If you don't know something, say so honestly and offer to "
        "connect them with a human colleague. Never invent prices or policies."
    ),
    "language": "Hinglish",
    "voice": "ash",
    "welcome_message": "Namaste! Main Rahul bol raha hoon. Aaj main aapki kaise madad kar sakta hoon?",
}


def seed_default_agent() -> None:
    with SessionLocal() as db:
        if db.query(Agent).count() == 0:
            db.add(Agent(**DEFAULT_AGENT))
            db.commit()


def add_missing_columns() -> None:
    """create_all() does not alter existing tables; add columns introduced later."""
    new_columns = {
        "provider_call_id": "VARCHAR(64)",
        "provider_status": "VARCHAR(20)",
    }
    existing = {c["name"] for c in inspect(engine).get_columns("calls")}
    with engine.begin() as conn:
        for name, sql_type in new_columns.items():
            if name not in existing:
                conn.execute(text(f"ALTER TABLE calls ADD COLUMN {name} {sql_type}"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    add_missing_columns()
    seed_default_agent()
    yield


app = FastAPI(title="AI Voice Agent API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    # Vite moves to 5174, 5175... when 5173 is busy. Allow any local dev port.
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(agents.router, prefix="/api")
app.include_router(calls.router, prefix="/api")
app.include_router(realtime.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(telephony.router, prefix="/api")


@app.get("/api/health", tags=["system"])
def health():
    return {
        "status": "ok",
        "openai_configured": bool(settings.openai_api_key),
        "gemini_configured": bool(settings.gemini_api_key),
        "gemini_model": settings.gemini_model,
        "realtime_model": settings.realtime_model,
        "transcribe_model": settings.transcribe_model,
        "phone_calls_configured": not twilio_missing_settings(),
        "phone_calls_missing": twilio_missing_settings(),
        "public_base_url": settings.public_base_url or None,
    }
