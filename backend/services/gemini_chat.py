"""Free-mode text brain: Google Gemini (free tier via Google AI Studio key).

In Free Mode the browser handles speech-to-text and text-to-speech for free,
and this service only turns the conversation text into the agent's next reply.
"""
import logging

import httpx

from config import settings

logger = logging.getLogger("voice_agent.gemini")

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class ChatError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _to_contents(messages: list[dict]) -> list[dict]:
    """Gemini needs alternating user/model turns that start with a user turn."""
    contents: list[dict] = []
    for m in messages:
        role = "user" if m["role"] == "user" else "model"
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += "\n" + m["text"]
        else:
            contents.append({"role": role, "parts": [{"text": m["text"]}]})
    if not contents or contents[0]["role"] != "user":
        contents.insert(0, {"role": "user", "parts": [{"text": "(The call has just connected.)"}]})
    return contents


async def generate_reply(instructions: str, messages: list[dict]) -> str:
    if not settings.gemini_api_key:
        raise ChatError(
            503,
            "GEMINI_API_KEY is not set in backend/.env. Get a free key at https://aistudio.google.com/apikey",
        )

    generation_config: dict = {"maxOutputTokens": 400, "temperature": 0.7}
    model = settings.gemini_model
    if "2.5" in model and "pro" not in model:
        # Skip hidden "thinking" tokens so short voice replies are fast and never empty.
        generation_config["thinkingConfig"] = {"thinkingBudget": 0}

    payload = {
        "system_instruction": {"parts": [{"text": instructions}]},
        "contents": _to_contents(messages),
        "generationConfig": generation_config,
    }
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(GEMINI_URL.format(model=model), headers=headers, json=payload)
    except httpx.HTTPError as exc:
        logger.error("Gemini request failed: %s", exc)
        raise ChatError(502, "Could not reach the Gemini API. Check your internet.") from exc

    if resp.status_code >= 400:
        detail = ""
        try:
            detail = resp.json().get("error", {}).get("message", "")
        except ValueError:
            pass
        logger.error("Gemini returned %s: %s", resp.status_code, detail)
        if resp.status_code == 429:
            raise ChatError(429, "Free Gemini limit reached. Wait a minute and try again.")
        if resp.status_code in (400, 401, 403) and "API key" in detail:
            raise ChatError(502, "Gemini rejected the API key. Check GEMINI_API_KEY in backend/.env.")
        if resp.status_code == 404:
            raise ChatError(502, f"Gemini model '{model}' not found. Change GEMINI_MODEL in backend/.env.")
        raise ChatError(502, f"Gemini error ({resp.status_code}): {detail or 'request failed'}")

    data = resp.json()
    try:
        parts = data["candidates"][0]["content"]["parts"]
        text = "".join(p.get("text", "") for p in parts).strip()
    except (KeyError, IndexError, TypeError):
        text = ""
    if not text:
        raise ChatError(502, "Gemini did not return a reply. Please say that again.")
    return text
