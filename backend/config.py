import os

from dotenv import load_dotenv

load_dotenv()


class Settings:
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
    realtime_model: str = os.getenv("REALTIME_MODEL", "gpt-realtime")
    transcribe_model: str = os.getenv("TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    # Real phone calls (Twilio)
    twilio_account_sid: str = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    twilio_auth_token: str = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    twilio_phone_number: str = os.getenv("TWILIO_PHONE_NUMBER", "").strip()
    # Public https URL that reaches this backend (for example your ngrok URL)
    public_base_url: str = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")
    twilio_validate_signature: bool = (
        os.getenv("TWILIO_VALIDATE_SIGNATURE", "true").strip().lower() != "false"
    )
    client_secret_ttl: int = int(os.getenv("CLIENT_SECRET_TTL_SECONDS", "600"))
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./voice_agent.db")
    cors_origins: list[str] = [
        o.strip()
        for o in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if o.strip()
    ]


settings = Settings()
