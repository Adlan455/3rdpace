
"""Shared pagination detection and navigation."""


class PaginationController:
    """Provides a standard interface for advancing listing pages."""

    CONTROL_SELECTOR = "a, button, [role='button']"

    def advance(self, page) -> bool:
        """Find and activate the next-page control."""

        previous_url = page.url
        previous_content = page.locator("body").inner_text()

        next_index = self._find_next_control(page)

        if next_index == -1:
            print("[PAGINATION] No next-page control found.")
            return False

        next_control = page.locator(
            self.CONTROL_SELECTOR
        ).nth(next_index)

        print("[PAGINATION] Activating next-page control.")

        try:
            next_control.click(timeout=10000)

            page.wait_for_function(
                """previous => (
                    location.href !== previous.url ||
                    document.body.innerText !== previous.content
                )""",
                arg={
                    "url": previous_url,
                    "content": previous_content
                },
                timeout=15000
            )

            print("[PAGINATION] Successfully advanced.")
            return True

        except Exception as error:
            print(
                f"[PAGINATION] Could not advance: {error}"
            )
            return False

    def _find_next_control(self, page) -> int:
        """Identify the most likely next-page control."""

        return page.locator(
            self.CONTROL_SELECTOR
        ).evaluate_all(
            """elements => {
                const normalise = value =>
                    (value || "")
                        .replace(/\\s+/g, " ")
                        .trim()
                        .toLowerCase();

                const score = element => {
                    const style = window.getComputedStyle(element);

                    if (
                        !element.getClientRects().length ||
                        style.visibility === "hidden" ||
                        style.display === "none" ||
                        element.disabled ||
                        element.getAttribute("aria-disabled") === "true" ||
                        element.closest(
                            ".mdp-readabler-voice-navigation-command"
                        )
                    ) {
                        return -1;
                    }

                    const text = normalise(
                        element.innerText || element.textContent
                    );

                    const label = normalise(
                        element.getAttribute("aria-label") ||
                        element.getAttribute("title")
                    );

                    const rel = normalise(
                        element.getAttribute("rel")
                    );

                    const href = element.getAttribute("href");

                    if (
                        element.matches("a.next.page-numbers") &&
                        href
                    ) {
                        return 5;
                    }

                    if (
                        element.classList.contains("next") &&
                        href
                    ) {
                        return 4;
                    }

                    if (rel.split(" ").includes("next")) {
                        return 4;
                    }

                    if (label.includes("next")) {
                        return 3;
                    }

                    if (/^next( page)?\\s*[→›>]?$/i.test(text)) {
                        return 2;
                    }

                    if (text === ">") {
                        return 1;
                    }

                    return -1;
                };

                const scores = elements.map(score);
                const highestScore = Math.max(...scores);

                if (highestScore < 0) {
                    return -1;
                }

                return scores.indexOf(highestScore);
            }"""
        )
