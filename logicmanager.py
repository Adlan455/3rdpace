"""Logic Manager (Syakir) - 3rdPace

What lives here:
  1. Quiz      - load quiz.json, turn onboarding form answers into profile fields
  2. Scoring   - the compatibility formula (pure Python, same rules as sql/rank_events.sql)
  3. Ranking   - get a user's ranked feed, from Supabase (rank_events) or in Python as a fallback

Other managers only need:
  parse_answers(form)                 -> (profile_fields, errors)      # IO Manager, onboarding page
  ranked_feed(signed_in_client)       -> list of ranked event dicts    # IO Manager, feed page
  rank_events_py(events, profile)     -> same shape, no database       # demo fallback / testing
"""
import json
from datetime import datetime
from pathlib import Path

# ---------------------------------------------------------------- 1. Quiz
# Single source of truth: static/quiz.json (the website loads the same file).
QUIZ = json.loads((Path(__file__).parent / "static" / "quiz.json").read_text(encoding="utf-8"))
SIZES = ("small", "medium", "large")
PURPOSES = ("social", "unwind", "learning", "fun")

# Budget is asked on the onboarding page (static/js/services/quiz.js) but isn't in quiz.json.
BUDGET_QUESTION = {
    "id": "q6", "field": "max_price", "text": "What's your budget per event?", "multi": False,
    "options": [{"label": "Free only", "value": 0}, {"label": "Up to $10", "value": 10},
                {"label": "Up to $20", "value": 20}, {"label": "Up to $50", "value": 50},
                {"label": "No limit", "value": None}],
}


def _normalise_question(q: dict) -> dict:
    """Accept both quiz.json styles: id 3 or "q3", and type "multi" or multi: true."""
    qid = str(q["id"])
    return {**q, "id": qid if qid.startswith("q") else "q" + qid,
            "multi": bool(q.get("multi") or q.get("type") == "multi")}


QUESTIONS = [_normalise_question(q) for q in QUIZ["questions"]]
if not any(q["field"] == "max_price" for q in QUESTIONS):
    QUESTIONS.append(BUDGET_QUESTION)
# interests is a list of strings (current) or of {"id": ...} objects (older format)
INTERESTS = [i if isinstance(i, str) else i["id"] for i in QUIZ["interests"]]


def _match(raw, options):
    """Return the option value matching a raw form answer, or None.

    Form values arrive as strings ("0.5", "small", "" for null), quiz.json values are typed.
    """
    for o in options:
        v = o["value"]
        if raw == v or str(raw) == ("" if v is None else str(v)):
            return o
        try:
            if v is not None and not isinstance(v, str) and float(raw) == float(v):
                return o
        except (TypeError, ValueError):
            pass
    return None


def parse_answers(form) -> tuple[dict, list[str]]:
    """Validate the onboarding answers and return (profile_fields, errors).

    `form` can be Flask's request.form or a plain dict ({"q3": ["social", "fun"], ...}).
    Keys: interests, q1..q6 (q6 = budget; "" or None means no limit).
    Also returns fields["quiz"]: the raw answers by question id, for profiles.quiz.
    """
    def get_list(key):
        if hasattr(form, "getlist"):
            return form.getlist(key)
        v = form.get(key, [])
        return v if isinstance(v, list) else [v]

    errors, fields, raw_answers = [], {}, {}
    pick = QUIZ.get("interest_pick", {})

    interests = list(dict.fromkeys(i for i in get_list("interests") if i in INTERESTS))
    if len(interests) < pick.get("min", 1):
        errors.append(f"Pick at least {pick.get('min', 1)} interests.")
    elif pick.get("max") and len(interests) > pick["max"]:
        errors.append(f"Pick at most {pick['max']} interests.")
    fields["interests"] = interests

    for q in QUESTIONS:
        key = q["id"]
        if not q["multi"]:
            if key not in form:
                errors.append(f"Please answer: {q['text']}")
                continue
            o = _match(form.get(key), q["options"])
            if o is None:
                errors.append(f"Please answer: {q['text']}")
                continue
            fields[q["field"]] = o["value"]
            raw_answers[key] = o["value"]
        else:
            picked = [o["value"] for o in (_match(v, q["options"]) for v in get_list(key)) if o]
            picked = list(dict.fromkeys(picked))
            if not picked:
                errors.append(f"Please answer: {q['text']}")
                continue
            if q.get("max") and len(picked) > q["max"]:
                errors.append(f"Pick at most {q['max']} for: {q['text']}")
                continue
            fields[q["field"]] = picked
            raw_answers[key] = picked

    fields["quiz"] = raw_answers
    return fields, errors


# ---------------------------------------------------------------- 2. Scoring
SIZE_VALUE = {"small": 0.0, "medium": 0.5, "large": 1.0}
GOAL_TEXT = {"social": "making friends", "unwind": "unwinding",
             "learning": "learning a skill", "fun": "having fun"}


def time_slot(start: datetime) -> str:
    """Event start (Singapore time) -> weekday_day / weekday_eve / weekend."""
    if start.weekday() >= 5:
        return "weekend"
    return "weekday_eve" if start.hour >= 18 else "weekday_day"


def score_event(event: dict, profile: dict, km: float | None = None) -> tuple[float, list[str]]:
    """Compatibility score (0-1) and up to 2 reasons. Same weights as sql/rank_events.sql.

    event needs: tags, size, energy, purposes, start_at (datetime or ISO string)
    profile needs: interests, pref_size, pref_energy, goals, explore, free_slots
    km: distance to the event; None -> neutral 0.5
    """
    a, b = set(event.get("tags") or []), set(profile.get("interests") or [])
    goals_hit = [g for g in event.get("purposes") or [] if g in (profile.get("goals") or [])]
    start = event["start_at"]
    if isinstance(start, str):
        start = datetime.fromisoformat(start)

    interest = len(a & b) / len(a | b) if a | b else 0.0
    fit = ((1 - abs(SIZE_VALUE[profile["pref_size"]] - SIZE_VALUE[event["size"]]))
           + (1 - abs(float(profile["pref_energy"]) - float(event["energy"])))) / 2
    goal = 1.0 if goals_hit else 0.0
    timing = 1.0 if time_slot(start) in (profile.get("free_slots") or []) else 0.3
    nearby = 0.5 if km is None else max(0.0, 1 - km / 20)
    new = 1.0 if not (a & b) else 0.0
    x = float(profile.get("explore") or 0)

    total = ((0.35 - 0.15 * x) * interest + 0.20 * fit + 0.15 * goal
             + 0.15 * timing + 0.15 * nearby + 0.15 * x * new)

    reasons = []
    if a & b:
        reasons.append("Matches: " + ", ".join(sorted(a & b)))
    if goals_hit:
        reasons.append("Good for " + GOAL_TEXT[goals_hit[0]])
    if event["size"] == profile["pref_size"]:
        reasons.append(event["size"].capitalize() + " group, like you prefer")
    elif fit >= 0.75:
        reasons.append("The vibe you like")
    if timing == 1:
        reasons.append("When you're free")
    if new and x >= 0.5:
        reasons.append("Something new to try")
    return round(total, 3), reasons[:2]


def is_allowed(event: dict, profile: dict) -> bool:
    """Hard filters: slots left and within budget (free events always pass)."""
    if (event.get("slots_left") or 0) <= 0:
        return False
    price, budget = float(event.get("price") or 0), profile.get("max_price")
    return price == 0 or budget is None or price <= float(budget)


def culture_pass_ok(event: dict, profile: dict) -> bool:
    """Badge only: the event accepts SG Culture Pass credits. Never filters or changes the score."""
    return bool(event.get("culture_pass_eligible"))


# ---------------------------------------------------------------- 3. Ranking
def rank_events_py(events: list[dict], profile: dict, limit: int = 20) -> list[dict]:
    """Rank in Python (no database). Use for testing, or as a demo fallback."""
    out = []
    for e in events:
        if not is_allowed(e, profile):
            continue
        s, reasons = score_event(e, profile, e.get("km"))
        out.append({**e, "score": s, "reasons": reasons, "culture_pass": culture_pass_ok(e, profile)})
    return sorted(out, key=lambda r: r["score"], reverse=True)[:limit]


def ranked_feed(client, limit: int = 20) -> list[dict]:
    """Ranked feed for the SIGNED-IN user, via the rank_events SQL function (sql/rank_events.sql).

    The function ranks for auth.uid(), so `client` must be signed in as that student
    (in the browser: sb.rpc('rank_events', { p_limit: 20 })). A client using the service key
    has no signed-in user and gets an empty list.
    Returns dicts with: event_id, title, score, reasons, culture_pass, start_at, venue, price, size, tags.
    """
    rows = client.rpc("rank_events", {"p_limit": limit}).execute().data or []
    if not rows:
        return []
    ids = [r["event_id"] for r in rows]
    details = {e["id"]: e for e in client.table("events")
               .select("id, start_at, venue, price, size, tags").in_("id", ids).execute().data}
    return [{**details.get(r["event_id"], {}), **r} for r in rows]
