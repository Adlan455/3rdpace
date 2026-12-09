
"""Playwright lifecycle and page-reading responsibilities."""

from playwright.sync_api import Browser, Page, Playwright, sync_playwright


class BrowserSession:
    """Owns browser startup/shutdown; callers receive pages, not browser internals."""

    def __init__(self, headless: bool = True, timeout_ms: int = 45000):
        self.headless = headless
        self.timeout_ms = timeout_ms
        self._playwright: Playwright | None = None
        self._browser: Browser | None = None

    def __enter__(self):
        self._playwright = sync_playwright().start()
        self._browser = self._playwright.chromium.launch(
            headless=self.headless
        )
        return self

    def __exit__(self, exc_type, exc, tb):
        if self._browser:
            self._browser.close()
        if self._playwright:
            self._playwright.stop()

    def new_page(self) -> Page:
        if not self._browser:
            raise RuntimeError(
                "BrowserSession must be used as a context manager."
            )

        page = self._browser.new_page()
        page.set_default_timeout(self.timeout_ms)
        return page


class PageReader:
    """Reads rendered page content and links."""

    def __init__(self, page: Page):
        self.page = page

    def open(self, url: str) -> None:
        """Open a page and allow dynamically loaded content to settle."""

        response = self.page.goto(
            url,
            wait_until="domcontentloaded"
        )

        if response:
            print(f"[BROWSER] HTTP status: {response.status}")

        print(f"[BROWSER] Opened: {self.page.url}")

        try:
            self.page.wait_for_load_state(
                "networkidle",
                timeout=10000
            )
        except Exception:
            print(
                "[BROWSER] Network did not become idle. "
                "Continuing with the loaded page."
            )

        self.page.wait_for_timeout(3000)

    def page_text(self) -> str:
        return self.page.locator("body").inner_text(
            timeout=15000
        )

    def links(self, base_url: str = "") -> list[dict[str, str]]:
        """Extract visible text and resolved URLs from page anchors."""

        return self.page.locator("a[href]").evaluate_all(
            """(anchors) => anchors.map(a => ({
                text: (
                    a.innerText ||
                    a.getAttribute('aria-label') ||
                    ''
                ).trim(),
                href: a.href
            })).filter(x => x.href && x.text)"""
        )

    def click_next_page(self) -> bool:
        """Click NLB's JavaScript pagination arrow and verify the update."""

        previous_content = self.page.locator(
            "body"
        ).inner_text()

        next_index = self.page.locator("a").evaluate_all(
            """anchors => anchors.findIndex(
                anchor =>
                    (anchor.innerText || anchor.textContent).trim() === ">"
                    && anchor.getAttribute("href")
            )"""
        )

        if next_index == -1:
            print("[PAGINATION] Next-page arrow (>) not found.")
            return False

        next_link = self.page.locator("a").nth(next_index)

        print("[PAGINATION] Clicking next-page arrow (>).")

        try:
            next_link.click()

            self.page.wait_for_function(
                """previous => document.body.innerText !== previous""",
                arg=previous_content,
                timeout=10000
            )

            self.page.wait_for_timeout(1000)

            current_content = self.page.locator(
                "body"
            ).inner_text()

            if current_content == previous_content:
                print("[PAGINATION] Calendar content did not change.")
                return False

            print("[PAGINATION] Calendar content successfully changed.")
            return True

        except Exception as error:
            print(
                f"[PAGINATION] Could not advance calendar: {error}"
            )
            return False

    def next_page_url(self) -> str | None:
        """Find a conventional next-page URL for ordinary pagination."""

        selectors = [
            'a[rel="next"]',
            'a[aria-label*="Next" i]',
            'a[title*="Next" i]',
            'a:has-text("Next")',
        ]

        for selector in selectors:
            locator = self.page.locator(selector).first

            try:
                if locator.count() and locator.is_visible():
                    href = locator.get_attribute("href")

                    if href and not href.startswith("javascript:"):
                        return self.page.evaluate(
                            "(href) => new URL(href, location.href).href",
                            href
                        )

            except Exception:
                continue

        return None

    def debug_page(self) -> None:
        """Print diagnostic information about the currently loaded page."""

        print("\n========== PAGE DEBUG ==========")
        print("URL:", self.page.url)
        print("TITLE:", self.page.title())
        print(
            "TOTAL LINKS:",
            self.page.locator("a[href]").count()
        )

        print("\nBODY TEXT (first 3000 characters):")

        try:
            print(self.page_text()[:3000])
        except Exception as error:
            print("Could not read body text:", error)

        print("\nFIRST 20 LINKS:")

        try:
            for link in self.links()[:20]:
                print(
                    f"- {link['text'][:100]} | {link['href']}"
                )
        except Exception as error:
            print("Could not extract links:", error)

        print("================================\n")
