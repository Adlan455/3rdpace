"""3rdPace ranking prototype - dummy data, no database needed.

Run:  python rank_prototype.py
Then play: change WEIGHTS-related numbers in score(), edit a persona's quiz answers,
or add events, and see how each persona's top 3 changes. Port the final formula to SQL on Day 2.
"""

SIZE = {"small": 0.0, "medium": 0.5, "large": 1.0}
GOAL_TEXT = {"social": "making friends", "unwind": "unwinding",
             "learning": "learning a skill", "fun": "having fun"}

EVENTS = [
    {"title": "Photography walk, Punggol", "tags": ["photography", "outdoors"], "size": "small",
     "energy": 0.0, "purposes": ["social", "fun"], "day": "sat", "hour": 9, "km": 1.5, "price": 0, "slots": 12},
    {"title": "Fintech hack night", "tags": ["tech", "finance"], "size": "large",
     "energy": 1.0, "purposes": ["learning", "social"], "day": "fri", "hour": 19, "km": 8, "price": 0, "slots": 40},
    {"title": "Pottery taster workshop", "tags": ["art", "wellness"], "size": "small",
     "energy": 0.0, "purposes": ["unwind", "learning"], "day": "sun", "hour": 14, "km": 6, "price": 15, "slots": 10},
    {"title": "Bouldering social", "tags": ["sports"], "size": "medium",
     "energy": 0.5, "purposes": ["social", "fun"], "day": "sat", "hour": 15, "km": 4, "price": 18, "slots": 20},
    {"title": "Startup founders panel", "tags": ["startup", "career"], "size": "large",
     "energy": 0.5, "purposes": ["learning"], "day": "wed", "hour": 19, "km": 12, "price": 0, "slots": 150},
    {"title": "Indie film screening + chat", "tags": ["film", "culture"], "size": "medium",
     "energy": 0.0, "purposes": ["unwind", "social"], "day": "thu", "hour": 20, "km": 9, "price": 12, "slots": 60},
    {"title": "Beach cleanup, East Coast", "tags": ["volunteering", "outdoors"], "size": "medium",
     "energy": 0.5, "purposes": ["social"], "day": "sun", "hour": 8, "km": 14, "price": 0, "slots": 80},
    {"title": "Music festival night", "tags": ["music"], "size": "large",
     "energy": 1.0, "purposes": ["fun"], "day": "sat", "hour": 19, "km": 16, "price": 45, "slots": 500},
    {"title": "SQL for analysts workshop", "tags": ["tech", "career"], "size": "small",
     "energy": 0.0, "purposes": ["learning"], "day": "tue", "hour": 14, "km": 0.5, "price": 0, "slots": 0},
]

PERSONAS = {
    "Aisyah (quiet photography fan)": {
        "interests": ["photography", "art", "outdoors"], "pref_size": "small", "pref_energy": 0.0,
        "goals": ["social", "fun"], "explore": 0.5, "free_slots": ["weekend"], "max_price": 20},
    "Ravi (big-crowd, high-energy techie)": {
        "interests": ["tech", "finance", "startup", "career"], "pref_size": "large", "pref_energy": 1.0,
        "goals": ["social", "learning"], "explore": 0.0, "free_slots": ["weekday_eve"], "max_price": None},
    "Mei (surprise-me, tight budget)": {
        "interests": ["food", "music"], "pref_size": "medium", "pref_energy": 0.5,
        "goals": ["fun"], "explore": 1.0, "free_slots": ["weekday_eve", "weekend"], "max_price": 10},
}


def slot(e):
    if e["day"] in ("sat", "sun"):
        return "weekend"
    return "weekday_eve" if e["hour"] >= 18 else "weekday_day"


def score(e, u):
    a, b = set(e["tags"]), set(u["interests"])
    goals_hit = [g for g in e["purposes"] if g in u["goals"]]
    p = {
        "interest": len(a & b) / len(a | b) if a | b else 0,
        "fit": ((1 - abs(SIZE[u["pref_size"]] - SIZE[e["size"]]))
                + (1 - abs(u["pref_energy"] - e["energy"]))) / 2,
        "goal": 1.0 if goals_hit else 0.0,
        "timing": 1.0 if slot(e) in u["free_slots"] else 0.3,
        "nearby": max(0.0, 1 - e["km"] / 20),
        "new": 1.0 if not (a & b) else 0.0,
    }
    x = u["explore"]
    total = ((0.35 - 0.15 * x) * p["interest"] + 0.20 * p["fit"] + 0.15 * p["goal"]
             + 0.15 * p["timing"] + 0.15 * p["nearby"] + 0.15 * x * p["new"])
    reasons = []
    if a & b:
        reasons.append("Matches: " + ", ".join(sorted(a & b)))
    if goals_hit:
        reasons.append("Good for " + GOAL_TEXT[goals_hit[0]])
    if e["size"] == u["pref_size"]:
        reasons.append(e["size"].capitalize() + " group, like you prefer")
    elif p["fit"] >= 0.75:
        reasons.append("The vibe you like")
    if p["timing"] == 1:
        reasons.append("When you're free")
    if p["new"] and x >= 0.5:
        reasons.append("Something new to try")
    return round(total, 3), reasons[:2]


def allowed(e, u):
    if e["slots"] <= 0:
        return False
    return e["price"] == 0 or u["max_price"] is None or e["price"] <= u["max_price"]


if __name__ == "__main__":
    for name, user in PERSONAS.items():
        print(f"\n=== {name} ===")
        ranked = sorted((e for e in EVENTS if allowed(e, user)),
                        key=lambda e: score(e, user)[0], reverse=True)
        for i, e in enumerate(ranked[:3], 1):
            s, reasons = score(e, user)
            print(f"{i}. {s:.3f}  {e['title']}  ->  {' | '.join(reasons)}")
