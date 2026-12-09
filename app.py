"""3rdPace IO Manager: serves the website and the public browser config.

Exposes only public values: the Supabase URL, the anon key, university logo
paths and the demo-account emails.
"""
import json
import os

from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, render_template

load_dotenv()  # reads .env (gitignored) if present

app = Flask(__name__)

UNI_IDS = ("nus", "ntu", "smu", "sutd", "sit", "suss")
LOGO_EXTS = ("svg", "png", "webp", "jpg")


def uni_logos():
    """Logo files present in static/img/unis, as {id: url}."""
    base = Path(app.static_folder) / "img" / "unis"
    found = {}
    for uid in UNI_IDS:
        for ext in LOGO_EXTS:
            if (base / f"{uid}.{ext}").is_file():
                found[uid] = f"/static/img/unis/{uid}.{ext}"
                break
    return found



def test_account_emails():
    """Emails in TEST_ACCOUNT_EMAILS (comma-separated). The old single TEST_ACCOUNT_EMAIL still works."""
    raw = os.environ.get("TEST_ACCOUNT_EMAILS", "") + "," + os.environ.get("TEST_ACCOUNT_EMAIL", "")
    return sorted({e.strip().lower() for e in raw.split(",") if e.strip()})


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/config.js")
def config_js():
    cfg = {
        "SUPABASE_URL": os.environ.get("SUPABASE_URL", ""),
        "SUPABASE_ANON_KEY": os.environ.get("SUPABASE_ANON_KEY", ""),
        "UNI_LOGOS": uni_logos(),
        # Demo shortcut: these addresses sign in with the fixed code, no email is sent.
        # Only ever point this at demo accounts - /config.js is public.
        "TEST_ACCOUNT_EMAILS": test_account_emails(),
    }
    body = "window.APP_CONFIG = " + json.dumps(cfg) + ";"
    return Response(body, mimetype="application/javascript",
                    headers={"Cache-Control": "no-store"})

@app.get("/healthz")
def healthz(): return {"ok": True}

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)
