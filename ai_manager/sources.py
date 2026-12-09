
"""Shared website source adapter and event-link normalization."""

from dataclasses import dataclass
from urllib.parse import urlparse


@dataclass(frozen=True)
class CandidateLink:
    """A discovered link that may lead to an individual event."""

    source: str
    text: str
    url: str


class EventSource:
    """Shared functionality for configured event websites."""

    def __init__(
        self,
        name: str,
        start_url: str,
        max_pages: int
    ):
        self.name = name
        self.start_url = start_url
        self.max_pages = max_pages
        self.domain = urlparse(start_url).netloc

    def is_listing_url(self, url: str) -> bool:
        """Only accept links from the configured website domain."""
        return urlparse(url).netloc == self.domain

    def normalize_candidates(
        self,
        links: list[dict[str, str]]
    ) -> list[CandidateLink]:
        """Normalize rendered anchors and remove duplicate links."""

        seen = set()
        candidates = []

        for link in links:
            url = link.get("href", "").split("#", 1)[0]
            text = " ".join(link.get("text", "").split())

            if not url or not text:
                continue

            if not self.is_listing_url(url):
                continue

            if url.rstrip("/") == self.start_url.rstrip("/"):
                continue

            if url in seen:
                continue

            seen.add(url)

            candidates.append(
                CandidateLink(
                    source=self.name,
                    text=text[:300],
                    url=url
                )
            )

        return candidates


def build_source(config) -> EventSource:
    """Build a source using settings loaded from sources.json."""

    if not config.start_url:
        raise ValueError(
            f"Missing start_url for source: {config.name}"
        )

    return EventSource(
        name=config.name,
        start_url=config.start_url,
        max_pages=config.max_pages
    )
