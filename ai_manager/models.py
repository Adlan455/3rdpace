"""Shared event data contracts.

Keeping the event contract in one module prevents website adapters, AI prompts,
validation and JSON persistence from quietly drifting apart.
"""
from dataclasses import asdict, dataclass
from typing import Any


@dataclass
class Event:
    title: str
    tags: list[str]
    size: str | None
    energy: float | None
    purposes: list[str]
    start_at: str | None
    km: float | None
    price: float | None
    slots_left: int | None
    culture_pass_eligible: bool | None = None
    url: str | None = None
    venue: str | None = None
    description: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Return JSON-ready data while omitting optional metadata not supplied."""
        result = asdict(self)
        # URL, venue and description are retained internally for traceability,
        # but the exported JSON stays aligned with the Logic Manager's agreed schema.
        for key in ("url", "venue", "description"):
            result.pop(key)
        if result["culture_pass_eligible"] is None:
            result.pop("culture_pass_eligible")
        return result
