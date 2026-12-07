# 3rdpace

Flask serves the pages; the browser talks to Supabase with the public anon key.

## Run
    python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
    export SUPABASE_URL=... SUPABASE_ANON_KEY=...   # public values only
    .venv/bin/python app.py

With no Supabase variables set, the app runs in demo mode (sample events, sign-in code 123456).
Never commit `.env`, the service key or the database password.
