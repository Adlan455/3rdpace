"""3rdPace IO Manager: serves the website and the public browser config.

Only the public Supabase URL and anon/publishable key are exposed.
"""
import json
import os

from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, render_template
from dotenv import load_dotenv
load_dotenv()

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
        # Optional dev/demo login: this one email signs in with code 123456 (no email is sent).
        # Comma-separated in TEST_ACCOUNT_EMAILS. Leave it unset in production.
        "UNI_LOGOS": uni_logos(),
        "TEST_ACCOUNT_EMAILS": test_account_emails(),
    }
    body = "window.APP_CONFIG = " + json.dumps(cfg) + ";"
    return Response(body, mimetype="application/javascript",
                    headers={"Cache-Control": "no-store"})

@app.get("/healthz")
def healthz(): return {"ok": True}

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)
