"""3rdPace IO Manager: serves the website and the public browser config.

Only the public Supabase URL and anon/publishable key are exposed.
"""
import json
import os

from flask import Flask, Response, render_template
from dotenv import load_dotenv
load_dotenv()

app = Flask(__name__)


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/config.js")
def config_js():
    cfg = {
        "SUPABASE_URL": os.environ.get("SUPABASE_URL", ""),
        "SUPABASE_ANON_KEY": os.environ.get("SUPABASE_ANON_KEY", ""),
    }
    body = "window.APP_CONFIG = " + json.dumps(cfg) + ";"
    return Response(body, mimetype="application/javascript",
                    headers={"Cache-Control": "no-store"})

@app.get("/healthz")
def healthz(): return {"ok": True}

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)
