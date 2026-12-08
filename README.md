# 3rdPace AI Event Manager

A standalone Python event-ingestion service for the two initial sources:

- NLB GoLibrary
- SG Culture Pass

It uses Playwright to render listing and event pages, Claude Haiku to triage links,
and Claude Sonnet to extract structured event data. Each successfully processed
event is written to its own JSON file.

## Important: what the AI does

Playwright performs browser navigation and reads rendered page content. The
application sends link metadata to Haiku and event-page text to Sonnet. Claude
does not independently operate a remote browser or click controls; the Python
pipeline coordinates the browser actions based on the model's selected link indexes.

## Requirements

- Python 3.10 or newer
- An Anthropic API key with access to the configured Haiku and Sonnet models
- Internet access to the two event websites

## Windows PowerShell setup

Open this folder in VS Code, then run:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
Copy-Item .env.example .env
```

Open `.env` in VS Code and replace:

```env
ANTHROPIC_API_KEY=PASTE_YOUR_CLAUDE_API_KEY_HERE
```

with your actual key. Do not commit `.env` to GitHub.

Run:

```powershell
python run.py
```

Output is written to `output/events/`, one `.json` file per event.

## Output contract

Required fields:

```json
{
  "title": "Photography walk",
  "tags": ["photography", "outdoors"],
  "size": "small",
  "energy": 0,
  "purposes": ["social", "fun"],
  "start_at": "2026-12-12T09:00:00+08:00",
  "km": null,
  "price": 0,
  "slots_left": 12
}
```

Unknown facts are `null`, not guessed. `km` is always `null` at ingestion because
distance depends on the end-user's location. Optional fields `culture_pass_eligible`,
`url`, `venue` and `description` are included only when extracted.

### Tag slug mapping

| User's tag | JSON slug |
|---|---|
| Art & exhibitions | `art` |
| Photography | `photography` |
| Music & gigs | `music` |
| Film & screenings | `film` |
| Crafts & DIY | `crafts` |
| Writing & books | `writing` |
| Sports | `sports` |
| Fitness | `fitness` |
| Outdoors & nature | `outdoors` |
| Dance | `dance` |
| Gaming | `gaming` |
| Board games | `board_games` |
| Food & cafés | `food` |
| Culture & heritage | `culture` |
| Languages | `languages` |
| Tech & making | `tech` |
| Talks & workshops | `talks` |
| Volunteering | `volunteering` |
| Sustainability | `sustainability` |
| Wellness & mindfulness | `wellness` |

The purposes list is limited to `social`, `unwind`, `learning` and `fun`.
`size` is `small`, `medium`, `large` or null. `energy` is 0, 0.5, 1 or null.

## Adding another website

1. Add a source entry to `config/sources.json` with a unique `name`, `start_url`,
   `enabled` and optional `max_pages`.
2. For a site needing custom listing behaviour, create a class in
   `ai_manager/sources.py` extending `BaseEventSource`.
3. Register the class in `build_source()`.

The shared pipeline, AI prompts, validator and JSON store do not need to change
unless the new source has a genuinely different event-page format.

## Notes and limitations

- Listing pages change over time. The generic anchor discovery and conventional
  next-page detection may need site-specific selectors if a website uses unusual
  pagination or loads more items only after scrolling.
- The configured SG Culture Pass URL starts at page 22, as supplied. The crawler
  follows conventional next links from there; it does not assume page 1 is desired.
- The crawler follows pagination links only when they are discoverable as links or
  next controls. It does not bypass CAPTCHAs, logins, paywalls or access controls.
- Respect each website's terms, robots guidance and reasonable request rates.
- This is a best-effort ingestion tool, not a guarantee that every event is found.
  Check the run log and compare output against each site's live listing.
- Model identifiers can change or differ by Anthropic account. If a configured
  model is unavailable, change the corresponding model variable in `.env` to a
  model ID available to your account.

## Claude model defaults

The defaults are `claude-haiku-5-5` for link filtering and `claude-sonnet-5-5` for event extraction. These IDs can be overridden in `.env` if your Anthropic account uses different model access.
