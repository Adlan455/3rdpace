import pytest
from ai_manager.validation import validate_event


def test_valid_event_keeps_unknown_values_null():
    event = validate_event({
        "title": "Photography walk",
        "tags": ["photography", "outdoors"],
        "size": "small",
        "energy": 0,
        "purposes": ["social", "fun"],
        "start_at": "2026-12-12T09:00:00+08:00",
        "price": 0,
        "slots_left": None,
    }, "https://example.com/event")
    result = event.to_dict()
    assert result["km"] is None
    assert result["slots_left"] is None
    assert result["tags"] == ["photography", "outdoors"]


def test_rejects_unknown_tag():
    with pytest.raises(ValueError):
        validate_event({
            "title": "Event", "tags": ["not_a_tag"], "size": None,
            "energy": None, "purposes": [], "start_at": None,
            "price": None, "slots_left": None,
        }, "https://example.com/event")


def test_rejects_invalid_energy():
    with pytest.raises(ValueError):
        validate_event({
            "title": "Event", "tags": [], "size": None,
            "energy": 0.2, "purposes": [], "start_at": None,
            "price": None, "slots_left": None,
        }, "https://example.com/event")
