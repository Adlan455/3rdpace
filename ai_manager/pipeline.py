
"""Coordinates browser sessions, pagination and event extraction."""

import logging
import time

from .browser import BrowserSession, PageReader
from .pagination import PaginationController
from .sources import build_source
from .validation import validate_event

logger = logging.getLogger(__name__)

# True = pagination testing only.
# False = normal Claude event extraction.
LISTING_ONLY = False


class EventIngestionPipeline:
    """Orchestrates browser crawling and AI event extraction."""

    def __init__(self, settings, ai, store):
        self.settings = settings
        self.ai = ai
        self.store = store
        self.pagination = PaginationController()

    def run(self) -> list[str]:
        saved_paths = []

        with BrowserSession(
            headless=self.settings.headless,
            timeout_ms=self.settings.navigation_timeout_ms,
        ) as browser:
            page = browser.new_page()
            reader = PageReader(page)

            for config in self.settings.sources:
                if not config.enabled:
                    continue

                source = build_source(config)

                self._print_source_information(source)

                if LISTING_ONLY:
                    visited_pages = self._test_listing_pages(
                        reader,
                        source.start_url,
                        source.max_pages,
                    )

                    print(
                        f"[SOURCE] {source.name}: "
                        f"{visited_pages} listing pages visited."
                    )

                    print(
                        f"[TEST MODE] Pagination test completed "
                        f"for {source.name}."
                    )

                    print(
                        "[TEST MODE] Skipping Claude API calls, "
                        "event extraction and JSON saving."
                    )

                    continue

                candidates = self._collect_candidates(
                    reader,
                    source,
                )

                candidate_list = self._remove_duplicates(
                    candidates
                )

                print(
                    f"[LINKS] {source.name}: "
                    f"{len(candidate_list)} unique candidate links."
                )

                self._process_candidates(
                    reader,
                    candidate_list,
                    saved_paths,
                )

            page.close()

        print(
            f"\n[COMPLETE] Total JSON files saved: "
            f"{len(saved_paths)}"
        )

        return saved_paths

    @staticmethod
    def _print_source_information(source) -> None:
        """Display the source configuration."""

        print(f"\n{'=' * 50}")
        print(f"[SOURCE] {source.name}")
        print(f"[SOURCE] Starting URL: {source.start_url}")
        print(f"[SOURCE] Maximum pages: {source.max_pages}")
        print(f"{'=' * 50}")

    def _test_listing_pages(
        self,
        reader,
        first_url: str,
        max_pages: int,
    ) -> int:
        """Test pagination through the shared controller."""

        print("\n[CRAWLER] Opening first listing page.")

        reader.open(first_url)

        visited_pages = 1

        print(
            f"[CRAWLER] Successfully opened listing page "
            f"1/{max_pages}"
        )

        while visited_pages < max_pages:
            advanced = self.pagination.advance(reader.page)

            if not advanced:
                print(
                    "[CRAWLER] Could not advance to another page."
                )
                break

            visited_pages += 1

            print(
                f"[CRAWLER] Successfully advanced to listing page "
                f"{visited_pages}/{max_pages}"
            )

        print(
            f"\n[CRAWLER] Total listing pages visited: "
            f"{visited_pages}"
        )

        return visited_pages

    def _collect_candidates(
        self,
        reader,
        source,
    ):
        """Collect event links while navigating listing pages."""

        candidates = []

        reader.open(source.start_url)

        visited_pages = 0

        while visited_pages < source.max_pages:
            visited_pages += 1

            print(
                f"\n[CRAWLER] Reading listing page "
                f"{visited_pages}/{source.max_pages}"
            )

            print(f"[CRAWLER] URL: {reader.page.url}")

            links = reader.links()

            page_candidates = source.normalize_candidates(
                links
            )

            print(
                f"[LINKS] Found {len(links)} anchors; "
                f"{len(page_candidates)} candidate links."
            )

            candidates.extend(page_candidates)

            if visited_pages >= source.max_pages:
                break

            advanced = self.pagination.advance(reader.page)

            if not advanced:
                print(
                    "[CRAWLER] No further listing pages available."
                )
                break

            time.sleep(
                self.settings.request_delay_seconds
            )

        print(
            f"\n[CRAWLER] Total listing pages visited: "
            f"{visited_pages}"
        )

        return candidates

    @staticmethod
    def _remove_duplicates(candidates):
        """Keep only one candidate for each event URL."""

        unique = {}

        for candidate in candidates:
            unique.setdefault(candidate.url, candidate)

        return list(unique.values())

    def _process_candidates(
        self,
        reader,
        candidates,
        saved_paths,
    ) -> None:
        """Run AI selection, event extraction and persistence."""

        if not candidates:
            logger.warning(
                "No event links found. Skipping Claude API call."
            )
            return

        prompt_candidates = [
            {
                "text": candidate.text,
                "url": candidate.url,
            }
            for candidate in candidates
        ]

        selected_indexes = self.ai.select_event_links(
            candidates[0].source,
            prompt_candidates,
        )

        logger.info(
            "%s: %d candidate links; Haiku selected %d",
            candidates[0].source,
            len(candidates),
            len(selected_indexes),
        )

        for index in selected_indexes:
            if not isinstance(index, int) or isinstance(index, bool):
                continue

            if index < 0 or index >= len(candidates):
                continue

            candidate = candidates[index]

            self._extract_and_save_event(
                reader,
                candidate,
                saved_paths,
            )

            time.sleep(
                self.settings.request_delay_seconds
            )

    def _extract_and_save_event(
        self,
        reader,
        candidate,
        saved_paths,
    ) -> None:
        """Extract, validate and save one event."""

        try:
            reader.open(candidate.url)

            page_text = reader.page_text()

            extracted = self.ai.extract_event(
                candidate.url,
                page_text,
            )

            event = validate_event(
                extracted,
                candidate.url,
            )

            saved_paths.append(
                str(self.store.save(event))
            )

            logger.info("Saved: %s", event.title)

        except Exception:
            logger.exception(
                "Could not process event page: %s",
                candidate.url,
            )
