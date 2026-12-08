"""Quick checks for logicmanager.py. Run:  python test_logicmanager.py   (or: pytest)"""
from logicmanager import parse_answers, rank_events_py, score_event

PROFILE = {"interests": ["photography", "art", "outdoors"], "pref_size": "small", "pref_energy": 0.0,
           "goals": ["social", "fun"], "explore": 0.5, "free_slots": ["weekend"], "max_price": 20}

EVENTS = [
    {"title": "Photography walk", "tags": ["photography", "outdoors"], "size": "small", "energy": 0,
     "purposes": ["social", "fun"], "start_at": "2026-12-12T09:00:00+08:00", "km": 1.5, "price": 0,
     "slots_left": 12},
    {"title": "Hack night", "tags": ["tech", "gaming"], "size": "large", "energy": 1,
     "purposes": ["learning"], "start_at": "2026-12-11T19:00:00+08:00", "km": 8, "price": 0, "slots_left": 40},
    {"title": "Sold out workshop", "tags": ["art"], "size": "small", "energy": 0, "purposes": ["learning"],
     "start_at": "2026-12-13T14:00:00+08:00", "km": 2, "price": 0, "slots_left": 0},
    {"title": "Pricey art fair", "tags": ["art", "culture"], "size": "large", "energy": 1, "purposes": ["fun"],
     "start_at": "2026-12-13T12:00:00+08:00", "km": 10, "price": 45, "slots_left": 200,
     "culture_pass_eligible": True},
]


def test_ranking_order_and_filters():
    ranked = rank_events_py(EVENTS, PROFILE)
    titles = [r["title"] for r in ranked]
    assert titles[0] == "Photography walk"
    assert "Sold out workshop" not in titles        # no slots
    assert "Pricey art fair" not in titles          # over budget
    assert ranked[0]["reasons"][0] == "Matches: outdoors, photography"


def test_score_range():
    for e in EVENTS:
        s, _ = score_event(e, PROFILE, e["km"])
        assert 0 <= s <= 1


def test_quiz_parsing():
    good = {"interests": ["art", "photography", "board_games"], "q1": "small", "q2": "0.5",
            "q3": ["social", "fun"], "q4": "1", "q5": ["weekend"], "q6": "20"}
    fields, errors = parse_answers(good)
    assert errors == [], errors
    assert fields["pref_energy"] == 0.5 and fields["explore"] == 1 and fields["max_price"] == 20
    assert fields["quiz"]["q3"] == ["social", "fun"]

    no_limit = dict(good, q6="")                       # "No limit" arrives as an empty value
    fields, errors = parse_answers(no_limit)
    assert errors == [] and fields["max_price"] is None

    bad = dict(good, q3=["social", "fun", "learning"])  # Q3 allows max 2
    _, errors = parse_answers(bad)
    assert any("at most 2" in e for e in errors)

    old_tags = dict(good, interests=["arts", "games", "career"])  # old vocabulary is rejected
    _, errors = parse_answers(old_tags)
    assert any("at least 3" in e for e in errors)


if __name__ == "__main__":
    test_ranking_order_and_filters()
    test_score_range()
    test_quiz_parsing()
    for r in rank_events_py(EVENTS, PROFILE):
        print(f"{r['score']:.3f}  {r['title']}  ->  {' | '.join(r['reasons'])}")
    print("All Logic Manager checks passed.")
