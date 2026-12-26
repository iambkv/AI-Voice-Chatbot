import re

from models import Agent

LANGUAGE_RULES = {
    "Hindi": (
        "Speak in natural, conversational Hindi. Use simple everyday words. "
        "If the caller switches to English, you may follow them."
    ),
    "English": (
        "Speak in clear, natural English with a friendly tone. "
        "If the caller speaks Hindi, reply in Hindi."
    ),
    "Hinglish": (
        "Speak in Hinglish, a natural mix of Hindi and English as used in everyday "
        "Indian conversation. Match the language the caller uses."
    ),
}


def _clean(value: str | None, limit: int = 100) -> str:
    """Strip control characters and cap length for values interpolated into prompts."""
    if not value:
        return ""
    value = re.sub(r"[\x00-\x1f\x7f]", " ", value).strip()
    return value[:limit]


SCRIPT_HINT = {
    "Hindi": "Write your reply in Devanagari script so it can be read aloud correctly.",
    "Hinglish": "Write Hindi words in Roman letters (Hinglish). Do not use Devanagari script.",
    "English": "",
}


def script_hint(language: str) -> str:
    return SCRIPT_HINT.get(language, "")


def build_instructions(
    agent: Agent,
    direction: str = "inbound",
    customer_name: str | None = None,
    channel: str = "browser",
) -> str:
    parts = [agent.system_prompt.strip()]
    parts.append("Language: " + LANGUAGE_RULES.get(agent.language, LANGUAGE_RULES["English"]))
    parts.append(
        "This is a live voice conversation. Keep replies short (one to three sentences), "
        "ask one question at a time, and never read out lists or markdown."
    )

    if channel == "phone":
        name = _clean(customer_name)
        who = f" {name}" if name else " the customer"
        parts.append(
            f"This is a real outbound phone call to{who}. You are an AI assistant and must "
            "say so if asked. The greeting has already been spoken. Reply in plain spoken "
            "text only: no emojis, symbols, markdown or URLs. If the person says they are "
            "busy or want to end the call, thank them politely and say goodbye."
        )
        hint = script_hint(agent.language)
        if hint:
            parts.append(hint)
    elif direction == "outbound":
        name = _clean(customer_name)
        who = f" named {name}" if name else ""
        parts.append(
            f"This is a demo of an outbound call. You are calling a customer{who}. "
            "Introduce yourself, state the purpose of the call briefly, and ask if it is "
            "a good time to talk. This is a simulation, so do not claim to be on a real "
            "phone line."
        )
    else:
        parts.append("This is an inbound call. The caller has just reached you.")
    return "\n\n".join(parts)
