"""Validate and normalize AI output before it reaches the Logic Manager."""
from datetime import datetime
from .claude_client import TAG_SLUGS, PURPOSES
from .models import Event


def _number_or_none(value, allowed=None):
    if value is None:
        return None
    number = float(value)
    if allowed is not None and number not in allowed:
        raise ValueError(f"Expected one of {allowed}, received {value!r}")
    return number


def validate_event(data: dict, url: str) -> Event:
    """Enforce the shared event contract and fail loudly on invalid AI classifications."""
    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("Event title is missing.")

    tags = data.get("tags", [])
    if not isinstance(tags, list) or any(tag not in TAG_SLUGS for tag in tags):
        raise ValueError(f"Invalid tags: {tags!r}")

    purposes = data.get("purposes", [])
    if not isinstance(purposes, list) or any(p not in PURPOSES for p in purposes):
        raise ValueError(f"Invalid purposes: {purposes!r}")

    size = data.get("size")
    if size not in (None, "small", "medium", "large"):
        raise ValueError(f"Invalid size: {size!r}")

    energy = _number_or_none(data.get("energy"), {0.0, 0.5, 1.0})
    start_at = data.get("start_at")
    if start_at is not None:
        if not isinstance(start_at, str):
            raise ValueError("start_at must be an ISO-8601 string or null.")
        datetime.fromisoformat(start_at.replace("Z", "+00:00"))

    price = _number_or_none(data.get("price"))
    if price is not None and price < 0:
        raise ValueError("price cannot be negative.")

    slots = data.get("slots_left")
    if slots is not None and (not isinstance(slots, int) or slots < 0):
        raise ValueError("slots_left must be a non-negative integer or null.")

    eligible = data.get("culture_pass_eligible")
    if eligible is not None and not isinstance(eligible, bool):
        raise ValueError("culture_pass_eligible must be boolean or null.")

    return Event(
        title=title.strip(),
        tags=list(dict.fromkeys(tags)),
        size=size,
        energy=energy,
        purposes=list(dict.fromkeys(purposes)),
        start_at=start_at,
        km=None,  # Requires the end-user's location; never fabricate a distance.
        price=price,
        slots_left=slots,
        culture_pass_eligible=eligible,
        url=url,
        venue=data.get("venue"),
        description=data.get("description"),
    )
