# 3rdPace

**Your third place, beyond lectures and work.** An inclusive, safe third place for students in Singapore: events from every campus and around the city, ranked to your vibe, with a group chat so you never walk in alone.

Built for HackRift 2026 (theme: Community).

## Try it

**Live site:** [3rdpace](https://3rdpace-production.up.railway.app/#/)

Sign-up needs a school email, so judges can use the demo account:

- **Emails:** name@school.edu.sg, adlan@school.edu.sg, syauqi@school.edu.sg, syakir@school.edu.sg
- **Code:** `123456` (no email is sent)

## The problem

Young Singaporeans aged 21 to 34 report the highest levels of loneliness of any age group (IPS, 2024), and 8% of youths say they have no close friends, double the 2013 figure (National Youth Survey, 2025). The events that help already exist, but they're scattered across club Instagram pages, Telegram channels and school portals, and walking in alone is the hardest part.

## What it does

1. **Sign up** with a school email, verified by a one-time code.
2. **Pick your vibe:** 3 to 6 interests, then 6 quick questions (group size, energy, goals, feed mix, free time, budget).
3. **See your matches:** events ranked for you, each with a match score and the top 2 reasons.
4. **Join and chat:** "I'm going" opens a live group chat for that event, with an icebreaker.

**Safe by design:** school emails only, Row Level Security on every table, chats and profiles visible only to people going to the same event, and report and block in every chat.

Schema, RLS policies and a 59-check acceptance suite live in `schema/` and `tests/`.

## Built with

Flask and JavaScript · Supabase (PostgreSQL, email sign-in, Realtime chat, Row Level Security) · Claude Haiku and Sonnet for finding and tagging events · Playwright

## Team

| Name | Role |
|---|---|
| Adlan | IO Manager: website and frontend |
| Nabil | AI Manager: event discovery with Claude |
| Syakir | Logic Manager: quiz, ranking and matching |
| Syauqi | Data Manager: database, security and data |

## Application

Flask serves the pages, while the browser communicates with Supabase using the public anon key.

### Run the Application

```bash
python3 -m venv .venv
pip install -r requirements.txt
```

Set the Supabase environment variables:

```bash
SUPABASE_URL=...
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_KEY=...
```

### Database

Run each file in the Supabase SQL editor, in this order:

```text
schema/001_schema.sql         tables, triggers, indexes
schema/002_patch.sql          column defaults, messages.hidden
schema/003_rls_policies.sql   row level security, 18 policies
schema/004_chat_window.sql    is_chat_open()
schema/005_consolidate.sql    tag vocabulary, public_profiles, report_message()
sql/rank_events.sql           ranking function the feed calls
sql/slots_trigger.sql         keeps slots_left in step with attendance
```

Then seed, run, and verify:

```bash
python import_events.py events_seed.csv   # 20 events + provenance rows
python app.py                             # serves the site on :5000
python tests/test_data_layer.py           # 59 checks
```

With no Supabase variables set, the application runs in demo mode with sample events and sign-in code `123456`.

## How events are ranked (Logic Manager)

Each student's feed is ranked by the `rank_events` database function (`sql/rank_events.sql`), which only scores the signed-in student's own feed. `logicmanager.py` has the same formula in Python for testing.

| Part | Weight | How it's scored |
|---|---|---|
| Interest match | 0.35 − 0.15 × explore | Overlap of the event's tags and the student's interests (Jaccard) |
| Size and energy fit | 0.20 | Average of (1 − size gap) and (1 − energy gap); sizes map to 0 / 0.5 / 1 |
| Goal match | 0.15 | 1 if any of the event's purposes is one of the student's goals, else 0 |
| Timing | 0.15 | 1 if the event's slot (weekday day, weekday evening, weekend) is in the student's free time, else 0.3 |
| Nearby | 0.15 | 1 − distance ÷ 20 km, never below 0 |
| Something new | 0.15 × explore | 1 if the event shares no tags with the student's interests, else 0 |

Only upcoming events with slots left and within the student's budget are shown (free events always are). Each event shows its top 2 reasons, such as "Matches: photography, outdoors".

Run the checks: `python test_logicmanager.py`

## AI Event Manager

A Python event-ingestion service that collects public events from NLB GoLibrary and SG Culture Pass.

It uses:
- **Playwright** for browser automation.
- **Claude Haiku** to filter event links.
- **Claude Sonnet** to extract event information.

Each successfully processed event is saved as an individual JSON file.

### Requirements

- Python 3.10+
- Git
- Anthropic API key
- Internet connection

### Installation (Windows PowerShell)

Run these commands from the project root directory.

**1. Create and activate virtual environment**

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**2. Install dependencies**

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

The event-ingestion service requires:

```text
anthropic>=0.49.0
playwright>=1.50.0
python-dotenv>=1.0.1
pytest
tzdata
```

**3. Install Playwright Chromium**

```powershell
playwright install chromium
```

**4. Configure environment variables**

```powershell
Copy-Item .env.example .env
```

Open `.env` and add your Anthropic API key:

```env
ANTHROPIC_API_KEY=YOUR_API_KEY
```

Keep your `.env` private. Never commit it, service keys or database passwords to GitHub.

### Run the Event Manager

```powershell
python run.py
```

Generated JSON files are saved in:

```text
output/events/
```

### Running Tests

```powershell
python -m pytest -v
```

Run tests after making code changes to check that existing functionality still works.

### Output JSON Format

Each event follows this structure:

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

- Unknown values are `null`, not guessed.
- `km` remains `null` because distance depends on the user's location.
- `culture_pass_eligible` is optional.
- `url`, `venue` and `description` are internal fields and are not exported.
- Do not add an `end_at` field.

Allowed purposes: `social`, `unwind`, `learning`, `fun`.

Allowed sizes: `small`, `medium`, `large`, `null`.

Allowed energy values: `0`, `0.5`, `1`, `null`.

### Adding Another Website

1. Add the source configuration to `config/sources.json`.
2. Create a custom source class in `ai_manager/sources.py` if required.
3. Register the class in `build_source()`.

### Notes

- Past events are skipped based on Singapore date and time. Currently ongoing events may still be retained.
- `tzdata` provides timezone database support on Windows.
- Website layouts and pagination may change, so crawlers may require updates.
- Claude model IDs can be changed in `.env` if your Anthropic account uses different model access.
- Respect website terms of use and reasonable request rates.

### Claude Model Defaults

- `claude-haiku-5-5`: Event link filtering.
- `claude-sonnet-5-5`: Event information extraction.
