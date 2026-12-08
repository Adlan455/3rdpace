"""Configuration loading and validation."""
import json
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


@dataclass(frozen=True)
class SourceConfig:
    name: str
    start_url: str
    enabled: bool = True
    max_pages: int = 30


@dataclass(frozen=True)
class Settings:
    api_key: str
    haiku_model: str
    sonnet_model: str
    headless: bool
    navigation_timeout_ms: int
    request_delay_seconds: float
    output_dir: Path
    sources: list[SourceConfig]


def load_settings(project_root: Path | None = None) -> Settings:
    """Load environment and source configuration without embedding secrets in code."""
    root = project_root or Path(__file__).resolve().parents[1]
    load_dotenv(root / ".env")

    api_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    if not api_key or api_key == "PASTE_YOUR_CLAUDE_API_KEY_HERE":
        raise ValueError(
            "ANTHROPIC_API_KEY is missing. Copy .env.example to .env and add your key."
        )

    source_file = root / "config" / "sources.json"
    raw = json.loads(source_file.read_text(encoding="utf-8"))
    sources = [
        SourceConfig(
            name=item["name"],
            start_url=item["start_url"],
            enabled=item.get("enabled", True),
            max_pages=int(item.get("max_pages", 30)),
        )
        for item in raw.get("sources", [])
    ]
    if not sources:
        raise ValueError(f"No sources configured in {source_file}")

    return Settings(
        api_key=api_key,
        haiku_model=os.getenv("ANTHROPIC_HAIKU_MODEL", "claude-haiku-5-5"),
        sonnet_model=os.getenv("ANTHROPIC_SONNET_MODEL", "claude-sonnet-5-5"),
        headless=os.getenv("HEADLESS", "true").lower() not in {"0", "false", "no"},
        navigation_timeout_ms=int(os.getenv("NAVIGATION_TIMEOUT_MS", "45000")),
        request_delay_seconds=float(os.getenv("REQUEST_DELAY_SECONDS", "1")),
        output_dir=Path(os.getenv("OUTPUT_DIR", "output/events")),
        sources=sources,
    )
