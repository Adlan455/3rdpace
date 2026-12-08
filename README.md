# 3rdPace

3rdPace is an event discovery application with a Python AI event-ingestion service.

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
```

Run:

```bash
python app.py
```

With no Supabase variables set, the application runs in demo mode with sample events and sign-in code `123456`.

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