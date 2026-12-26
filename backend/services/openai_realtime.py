"""Creates short-lived Realtime client secrets (ephemeral keys) for the browser.

The permanent OPENAI_API_KEY is only ever used here, on the server.
Docs: POST https://api.openai.com/v1/realtime/client_secrets
"""
import logging

import httpx

from config import settings

logger = logging.getLogger("voice_agent.realtime")

CLIENT_SECRETS_URL = "https://api.openai.com/v1/realtime/client_secrets"


class RealtimeError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


async def create_client_secret(instructions: str, voice: str) -> dict:
    if not settings.openai_api_key:
        raise RealtimeError(
            503, "OPENAI_API_KEY is not configured on the server. Add it to backend/.env."
        )

    ttl = min(max(settings.client_secret_ttl, 10), 7200)
    payload = {
        "expires_after": {"anchor": "created_at", "seconds": ttl},
        "session": {
            "type": "realtime",
            "model": settings.realtime_model,
            "instructions": instructions,
            "audio": {
                "input": {
                    "transcription": {"model": settings.transcribe_model},
                    "turn_detection": {"type": "server_vad"},
                },
                "output": {"voice": voice},
            },
        },
    }
    headers = {
        "Authorization": f"Bearer {settings.openai_api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(CLIENT_SECRETS_URL, headers=headers, json=payload)
    except httpx.HTTPError as exc:
        logger.error("OpenAI request failed: %s", exc)
        raise RealtimeError(502, "Could not reach the OpenAI API. Check your network.") from exc

    if resp.status_code >= 400:
        detail = ""
        try:
            detail = resp.json().get("error", {}).get("message", "")
        except ValueError:
            pass
        logger.error("OpenAI returned %s: %s", resp.status_code, detail)
        if resp.status_code == 401:
            raise RealtimeError(502, "OpenAI rejected the server API key (401). Check OPENAI_API_KEY.")
        raise RealtimeError(502, f"OpenAI error ({resp.status_code}): {detail or 'request failed'}")

    data = resp.json()
    value = data.get("value") or (data.get("client_secret") or {}).get("value")
    if not value:
        raise RealtimeError(502, "OpenAI response did not include a client secret.")
    return {"value": value, "expires_at": data.get("expires_at")}
