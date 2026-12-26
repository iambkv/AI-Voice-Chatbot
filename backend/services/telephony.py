"""Telephony providers.

Twilio places real outbound calls. The AI conversation on the call is turn-based:
Twilio <Gather input="speech"> turns the caller's speech into text, Gemini writes
the reply, and Twilio <Say> speaks it. Exotel is still a placeholder.

Uses Twilio's REST API directly through httpx (no extra SDK needed).
"""
import base64
import hashlib
import hmac
import logging
from abc import ABC, abstractmethod

import httpx

from config import settings

logger = logging.getLogger("voice_agent.telephony")


class TelephonyError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class TelephonyProvider(ABC):
    name: str

    @abstractmethod
    async def start_outbound_call(self, to_number: str, call_id: int) -> str:
        """Place an outbound call and return the provider's call identifier."""

    @abstractmethod
    async def end_call(self, provider_call_id: str) -> None:
        """Hang up an active call."""


def twilio_missing_settings() -> list[str]:
    missing = []
    if not settings.twilio_account_sid:
        missing.append("TWILIO_ACCOUNT_SID")
    if not settings.twilio_auth_token:
        missing.append("TWILIO_AUTH_TOKEN")
    if not settings.twilio_phone_number:
        missing.append("TWILIO_PHONE_NUMBER")
    if not settings.public_base_url.startswith("https://"):
        missing.append("PUBLIC_BASE_URL (https ngrok URL)")
    if not settings.gemini_api_key:
        missing.append("GEMINI_API_KEY")
    return missing


def webhook_url(path: str) -> str:
    return f"{settings.public_base_url}/api/telephony/twilio/{path}"


def twilio_signature_valid(url: str, params: dict[str, str], signature: str) -> bool:
    """Twilio request validation: HMAC-SHA1 over URL + sorted POST params, base64."""
    data = url + "".join(f"{k}{params[k]}" for k in sorted(params))
    digest = hmac.new(settings.twilio_auth_token.encode(), data.encode(), hashlib.sha1).digest()
    expected = base64.b64encode(digest).decode()
    return hmac.compare_digest(expected, signature or "")


class TwilioProvider(TelephonyProvider):
    name = "twilio"

    @property
    def _base(self) -> str:
        return f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}"

    @property
    def _auth(self) -> tuple[str, str]:
        return (settings.twilio_account_sid, settings.twilio_auth_token)

    async def _post(self, path: str, data: dict) -> dict:
        try:
            async with httpx.AsyncClient(timeout=20, auth=self._auth) as client:
                resp = await client.post(f"{self._base}{path}", data=data)
        except httpx.HTTPError as exc:
            logger.error("Twilio request failed: %s", exc)
            raise TelephonyError(502, "Could not reach Twilio. Check your internet.") from exc

        if resp.status_code >= 400:
            try:
                body = resp.json()
            except ValueError:
                body = {}
            message = body.get("message") or "request failed"
            code = body.get("code")
            logger.error("Twilio returned %s (%s): %s", resp.status_code, code, message)
            if resp.status_code == 401:
                message = "Twilio rejected the Account SID / Auth Token."
            elif code == 21219:
                message = (
                    "Twilio trial accounts can only call verified numbers. Verify this number "
                    "in the Twilio Console (Phone Numbers > Verified Caller IDs)."
                )
            elif code in (21215, 21216):
                message = (
                    "Calls to this country are blocked. Enable it in Twilio Console > Voice > "
                    "Settings > Geo permissions."
                )
            raise TelephonyError(502, f"Twilio error: {message}")
        return resp.json()

    async def start_outbound_call(self, to_number: str, call_id: int) -> str:
        # Trial accounts reject optional parameters (StatusCallback, Timeout, ...),
        # so send only the required ones. Status is read with fetch_call() instead.
        data = {
            "To": to_number,
            "From": settings.twilio_phone_number,
            "Url": webhook_url(f"voice?call_id={call_id}"),
        }
        result = await self._post("/Calls.json", data)
        return result["sid"]

    async def fetch_call(self, provider_call_id: str) -> dict:
        """Current call status from Twilio: {'status': ..., 'duration': ...}."""
        try:
            async with httpx.AsyncClient(timeout=10, auth=self._auth) as client:
                resp = await client.get(f"{self._base}/Calls/{provider_call_id}.json")
        except httpx.HTTPError as exc:
            raise TelephonyError(502, "Could not reach Twilio.") from exc
        if resp.status_code >= 400:
            raise TelephonyError(502, f"Twilio status lookup failed ({resp.status_code}).")
        return resp.json()

    async def end_call(self, provider_call_id: str) -> None:
        await self._post(f"/Calls/{provider_call_id}.json", {"Status": "completed"})


class ExotelProvider(TelephonyProvider):
    name = "exotel"

    async def start_outbound_call(self, to_number: str, call_id: int) -> str:
        raise TelephonyError(501, "Exotel integration is planned for a later phase.")

    async def end_call(self, provider_call_id: str) -> None:
        raise TelephonyError(501, "Exotel integration is planned for a later phase.")


PROVIDERS: dict[str, TelephonyProvider] = {
    "twilio": TwilioProvider(),
    "exotel": ExotelProvider(),
}
