import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Language = Literal["Hindi", "English", "Hinglish"]
Voice = Literal[
    "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse", "marin", "cedar"
]
Direction = Literal["inbound", "outbound"]
CallStatus = Literal["completed", "failed", "in_progress"]


# ---------- Agents ----------
class AgentBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=500)
    system_prompt: str = Field(min_length=1, max_length=8000)
    language: Language = "Hinglish"
    voice: Voice = "alloy"
    welcome_message: str = Field(default="", max_length=500)

    @field_validator("name", "system_prompt")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v


class AgentCreate(AgentBase):
    pass


class AgentUpdate(AgentBase):
    pass


class AgentOut(AgentBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


# ---------- Calls ----------
class TranscriptIn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=10000)


class TranscriptOut(TranscriptIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sequence: int
    created_at: datetime


class CallCreate(BaseModel):
    agent_id: int | None = None
    direction: Direction
    status: CallStatus = "completed"
    channel: Literal["browser", "twilio", "exotel"] = "browser"
    customer_name: str | None = Field(default=None, max_length=100)
    customer_phone: str | None = Field(default=None, max_length=30)
    started_at: datetime
    ended_at: datetime | None = None
    duration_seconds: int = Field(default=0, ge=0, le=86400)
    transcripts: list[TranscriptIn] = Field(default_factory=list, max_length=2000)


class CallOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_id: int | None
    agent_name: str
    direction: Direction
    status: CallStatus
    channel: str
    customer_name: str | None
    customer_phone: str | None
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: int
    provider_status: str | None = None


class PhoneCallRequest(BaseModel):
    agent_id: int
    customer_name: str = Field(min_length=1, max_length=100)
    customer_phone: str = Field(min_length=7, max_length=20)

    @field_validator("customer_name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v

    @field_validator("customer_phone")
    @classmethod
    def e164(cls, v: str) -> str:
        digits = re.sub(r"[\s\-()]", "", v)
        if re.fullmatch(r"[6-9]\d{9}", digits):  # 10-digit Indian mobile
            digits = "+91" + digits
        if not re.fullmatch(r"\+[1-9]\d{7,14}", digits):
            raise ValueError("use international format with country code, e.g. +919876543210")
        return digits


class CallDetail(CallOut):
    transcripts: list[TranscriptOut] = []


class CallStats(BaseModel):
    total_calls: int
    inbound_calls: int
    outbound_calls: int
    successful_calls: int
    failed_calls: int


# ---------- Free mode chat ----------
class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    agent_id: int
    direction: Direction = "inbound"
    customer_name: str | None = Field(default=None, max_length=100)
    messages: list[ChatMessage] = Field(min_length=1, max_length=60)


class ChatResponse(BaseModel):
    reply: str


# ---------- Realtime ----------
class RealtimeSessionRequest(BaseModel):
    agent_id: int
    direction: Direction = "inbound"
    customer_name: str | None = Field(default=None, max_length=100)


class RealtimeSessionResponse(BaseModel):
    client_secret: str
    expires_at: int | None = None
    model: str
    voice: str
    agent_id: int
    agent_name: str
    welcome_message: str
