"""
Import events_seed.csv into the 3rdPace Supabase `events` table.

Run from the repo root, in the venv, with .env containing:
    SUPABASE_URL=...
    SUPABASE_SERVICE_KEY=...        <- server-side only, never commit

    pip install supabase python-dotenv
    python import_events.py

Idempotent: the event id is a UUIDv5 derived from the title, so re-running
this file updates the same rows instead of duplicating them.

Array fields (tags, purposes) use "|" as the separator in the CSV, because
the CSV itself is comma-delimited. They are converted to Python lists here,
which supabase-py sends to Postgres as text[].

Placeholder note: image_url points at picsum.photos and primary_url points at
venue listing pages, not at the individual events. Swap both before the demo
if you want the feed to look real; nothing in the schema depends on them.
"""

import csv
import json
import os
import sys
import uuid
from datetime import datetime, timezone

from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_KEY = os.environ["SUPABASE_SERVICE_KEY"]

# namespace for deterministic event ids (URL namespace, fixed forever)
NS = uuid.UUID("6ba7b810-9dad-11d1-80b4-00c04fd430c8")

# must match quiz.json and the AI Manager's Literal[...] exactly
ALLOWED_TAGS = {
    "art", "photography", "music", "film", "crafts", "writing",
    "sports", "fitness", "outdoors", "dance", "gaming", "boardgames",
    "food", "culture", "languages", "tech", "talks", "volunteering",
    "sustainability", "wellness",
}
ALLOWED_PURPOSES = {"social", "unwind", "learning", "fun"}
ALLOWED_SIZES = {"small", "medium", "large"}
ALLOWED_ENERGY = {0.0, 0.5, 1.0}


def split_array(value: str) -> list[str]:
    """Accept any of: "art|culture", "{art,culture}", '["art","culture"]', "{}", "art"."""
    if not value:
        return []
    text = value.strip()
    if text.startswith("["):
        try:
            parsed = json.loads(text)
            if isinstance(parsed, list):
                return [str(item).strip() for item in parsed if str(item).strip()]
        except (ValueError, TypeError):
            pass
    if text.startswith("{") and text.endswith("}"):
        text = text[1:-1]
        parts = text.split(",")
    elif "|" in text:
        parts = text.split("|")
    else:
        parts = [text]
    return [part.strip().strip('"').strip() for part in parts if part.strip()]


def as_bool(value: str) -> bool:
    return value.strip().lower() in ("true", "1", "yes", "y")


def validate(row: dict) -> dict:
    """Fail loudly here rather than writing a tag nobody can match later."""
    bad_tags = set(row["tags"]) - ALLOWED_TAGS
    if bad_tags:
        raise SystemExit(f"{row['title']}: unknown tags {bad_tags}")
    bad_purposes = set(row["purposes"]) - ALLOWED_PURPOSES
    if bad_purposes:
        raise SystemExit(f"{row['title']}: unknown purposes {bad_purposes}")
    if row["size"] not in ALLOWED_SIZES:
        raise SystemExit(f"{row['title']}: unknown size {row['size']!r}")
    if row["energy"] not in ALLOWED_ENERGY:
        raise SystemExit(f"{row['title']}: unknown energy {row['energy']!r}")
    return row


def load_rows(path: str = "events_seed.csv") -> list[dict]:
    rows = []
    with open(path, newline="", encoding="utf-8") as handle:
        for raw in csv.DictReader(handle):
            row = {
                "id": str(uuid.uuid5(NS, "3rdpace:" + raw["title"])),
                "title": raw["title"].strip(),
                "description": raw["description"].strip() or None,
                "start_at": raw["start_at"].strip(),
                "end_at": raw["end_at"].strip() or None,
                "venue": raw["venue"].strip() or None,
                "price": float(raw["price"] or 0),
                "slots_left": int(raw["slots_left"] or 0),
                "tags": split_array(raw["tags"]),
                "size": raw["size"].strip(),
                "energy": float(raw["energy"] or 0),
                "purposes": split_array(raw["purposes"]),
                "culture_pass_eligible": as_bool(raw["culture_pass_eligible"]),
                "organiser": raw["organiser"].strip() or None,
                "image_url": raw["image_url"].strip() or None,
                "primary_url": raw["primary_url"].strip() or None,
                "fetched_at": datetime.now(timezone.utc).isoformat(),
                "status": "upcoming",
                "raw": {"seed": True, "imported_from": path},
            }
            rows.append(validate(row))
    return rows


def main() -> None:
    path = sys.argv[1] if len(sys.argv) > 1 else "events_seed.csv"
    rows = load_rows(path)
    client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)

    client.table("events").upsert(rows, on_conflict="id").execute()
    print(f"upserted {len(rows)} events")

    # one provenance row per event, so event_sources is never empty
    sources = [
        {
            "event_id": row["id"],
            "source": "manual",
            "external_id": row["id"],
            "url": row["primary_url"],
        }
        for row in rows
    ]
    client.table("event_sources").upsert(
        sources, on_conflict="source,external_id"
    ).execute()
    print(f"upserted {len(sources)} event_sources rows")


if __name__ == "__main__":
    main()
