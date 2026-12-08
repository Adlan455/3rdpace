"""Filesystem persistence; one validated event per JSON file."""
import json
import re
from pathlib import Path
from .models import Event


class JsonEventStore:
    """Owns filename generation and atomic writes, not scraping or AI decisions."""

    def __init__(self, output_dir: Path):
        self.output_dir = output_dir

    @staticmethod
    def _filename(title: str, url: str) -> str:
        slug = re.sub(r"[^a-z0-9]+", "_", title.lower()).strip("_")[:70] or "event"
        suffix = re.sub(r"[^a-f0-9]", "", __import__("hashlib").sha1(url.encode()).hexdigest())[:8]
        return f"{slug}_{suffix}.json"

    def save(self, event: Event) -> Path:
        self.output_dir.mkdir(parents=True, exist_ok=True)
        url = event.url or event.title
        destination = self.output_dir / self._filename(event.title, url)
        temporary = destination.with_suffix(".json.tmp")
        temporary.write_text(
            json.dumps(event.to_dict(), ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        temporary.replace(destination)
        return destination
