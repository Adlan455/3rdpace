"""
tests/test_data_layer.py -- acceptance tests for the whole data layer.

    python tests/test_data_layer.py

No pytest needed. Prints one line per check, exits 1 if anything fails.

Sections
  A. config            environment wired up at all
  B. schema            every table and column the app depends on exists
  C. seed integrity    the 20 events are complete and internally consistent
  D. constraints       the DATABASE enforces the rules, not just the importer
  E. chat window       rooms open for future events, closed for past ones
  F. anonymous / RLS   what a stranger with the public key can and cannot do
  G. profiles          account data is valid
  H. operations        CRUD paths that work with the service key
  I. quality report    informational counts, never fails the run

Everything that writes uses a clearly marked temp row and deletes it again.
Nothing here modifies seed data or demo accounts.
"""

import os
import sys
import traceback
import uuid
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

# ------------------------------------------------------------------ contract
CANONICAL_TAGS = [
    "art", "photography", "music", "film", "crafts", "writing",
    "sports", "fitness", "outdoors", "dance", "gaming", "boardgames",
    "food", "culture", "languages", "tech", "talks", "volunteering",
    "sustainability", "wellness",
]
PURPOSES = {"social", "unwind", "learning", "fun"}
SIZES = {"small", "medium", "large"}
ENERGIES = {0.0, 0.5, 1.0}
STATUSES = {"upcoming", "cancelled", "archived"}
ATTENDANCE_STATUSES = {"going", "attended"}

EVENT_COLUMNS = (
    "id,title,description,start_at,end_at,venue,location,price,slots_left,tags,"
    "size,energy,purposes,culture_pass_eligible,organiser,image_url,primary_url,"
    "fetched_at,status,raw,created_at,updated_at"
)
PROFILE_COLUMNS = (
    "id,name,school,course,dob,handles,gallery,interests,quiz,pref_size,"
    "pref_energy,goals,explore,free_slots,max_price,location,onboarded_at,"
    "created_at,updated_at"
)

passed, failed, skipped = [], [], []


class SkipTest(Exception):
    """A check that cannot run yet (e.g. no accounts exist)."""


def check(name, fn):
    try:
        detail = fn()
        passed.append(name)
        print(f"  PASS  {name}" + (f"  ({detail})" if detail else ""))
    except SkipTest as exc:
        skipped.append(name)
        print(f"  SKIP  {name}  ({exc})")
    except AssertionError as exc:
        failed.append(name)
        print(f"  FAIL  {name}  ({exc})")
    except Exception as exc:  # noqa: BLE001
        failed.append(name)
        print(f"  FAIL  {name}  ({type(exc).__name__}: {str(exc)[:140]}")


def section(title):
    print(f"\n=== {title} ===")


def skip(reason):
    raise SkipTest(reason)


def expect_error(fn, needle="", label="call"):
    """Assert fn raises, and that the message mentions `needle` if given."""
    try:
        fn()
    except Exception as exc:  # noqa: BLE001
        text = str(exc)
        if needle and needle.lower() not in text.lower():
            raise AssertionError(
                f"{label}: error did not mention {needle!r} -- got {text[:120]}"
            )
        return text[:110].replace("\n", " ")
    raise AssertionError(f"{label}: expected an error, but it succeeded")


def parse_time(value):
    if not value:
        return None
    return datetime.fromisoformat(str(value).replace("Z", "+00:00"))


def temp_title():
    return f"ZZ TEST {uuid.uuid4().hex[:8]}"


# ================================================================== main

def main():
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY")
    anon = os.environ.get("SUPABASE_ANON_KEY")

    section("A. config")
    check("SUPABASE_URL is set", lambda: _require(url, "SUPABASE_URL"))
    check("SUPABASE_SERVICE_KEY is set", lambda: _require(key, "SUPABASE_SERVICE_KEY"))
    check("SUPABASE_ANON_KEY is set", lambda: _require(anon, "SUPABASE_ANON_KEY"))
    if not url or not key:
        return _finish()

    db = create_client(url, key)

    # ---------------------------------------------------------------- schema
    section("B. schema")
    for table in ("profiles", "events", "event_sources", "attendance",
                  "messages", "reports", "blocks"):
        check(f"table {table} exists",
              lambda t=table: _table_exists(db, t))

    check("events has every expected column",
          lambda: _columns_ok(db, "events", EVENT_COLUMNS))
    check("profiles has every expected column",
          lambda: _columns_ok(db, "profiles", PROFILE_COLUMNS))
    check("messages has hidden column",
          lambda: _columns_ok(db, "messages", "id,event_id,user_id,body,sent_at,hidden"))

    # ---------------------------------------------------------------- seed
    section("C. seed integrity")
    events = db.table("events").select("*").execute().data or []
    check("events table is not empty",
          lambda: f"{len(events)} rows" if events else _fail("no events"))
    check("event titles are unique", lambda: _unique_titles(events))
    check("every event has at least one tag", lambda: _non_empty_tags(events))
    check("every tag is canonical", lambda: _tags_ok(events))
    check("every purpose is allowed", lambda: _purposes_ok(events))
    check("size and energy are valid", lambda: _size_energy_ok(events))
    check("timestamps parse and end >= start", lambda: _times_ok(events))
    check("status values are known", lambda: _status_ok(events))
    check("every event has a source row", lambda: _sources_ok(db, events))
    check("source rows are not orphaned", lambda: _sources_no_orphans(db, events))
    check("at least one Culture Pass event exists", lambda: _culture_pass(events))
    check("upcoming events are in the future", lambda: _upcoming_in_future(events))

    # ---------------------------------------------------------------- constraints
    section("D. constraints enforced by the database")

    def bad_tag():
        try:
            row = _temp_event(db, tags=["not_a_tag"])
        except Exception as exc:  # noqa: BLE001
            return str(exc)[:90]
        _delete_event(db, row["id"])
        raise AssertionError("invalid tag was accepted")

    check("invalid tag rejected (tags_canonical)", bad_tag)
    check("array columns arrive as lists", lambda: _arrays_are_lists(db))
    check("empty arrays round-trip as []", lambda: _empty_arrays(db))

    check("size outside the set is rejected",
          lambda: expect_error(lambda: _temp_event(db, size="huge"), "size", "size"))
    check("energy outside the set is rejected",
          lambda: expect_error(lambda: _temp_event(db, energy=0.7), "energy", "energy"))
    check("negative price is rejected",
          lambda: expect_error(lambda: _temp_event(db, price=-1), "price", "price"))
    check("negative slots is rejected",
          lambda: expect_error(lambda: _temp_event(db, slots_left=-1), "slots", "slots"))
    check("end before start is rejected",
          lambda: expect_error(lambda: _temp_event(db, end_before_start=True), "", "end_at"))
    check("unknown status is rejected",
          lambda: expect_error(lambda: _temp_event(db, status="banana"), "status", "status"))

    check("message body longer than 1000 is rejected",
          lambda: _long_message_rejected(db, events))
    check("empty message body is rejected",
          lambda: _empty_message_rejected(db, events))

    profiles = db.table("profiles").select("*").execute().data or []

    check("duplicate attendance is rejected (23505)",
          lambda: _duplicate_attendance(db, events, profiles))
    check("self-block is rejected",
          lambda: _self_block_rejected(db, profiles))
    check("report with no target is rejected",
          lambda: _report_needs_target(db, profiles))
    check("duplicate source row is rejected",
          lambda: _duplicate_source_rejected(db, events))

    # ---------------------------------------------------------------- chat window
    section("E. chat window")
    future_id, past_id = None, None

    def future_open():
        nonlocal future_id
        row = _temp_event(db, start=datetime.now(timezone.utc) + timedelta(days=30))
        future_id = row["id"]
        value = db.rpc("is_chat_open", {"ev": future_id}).execute().data
        assert value is True, f"is_chat_open returned {value}"
        return "true"

    def past_closed():
        nonlocal past_id
        row = _temp_event(db, start=datetime.now(timezone.utc) - timedelta(days=30))
        past_id = row["id"]
        value = db.rpc("is_chat_open", {"ev": past_id}).execute().data
        assert value is False, f"is_chat_open returned {value}"
        return "false"

    check("is_chat_open true for a future event", future_open)
    check("is_chat_open false for a past event", past_closed)
    for temp_id in (future_id, past_id):
        if temp_id:
            _delete_event(db, temp_id)

    # ---------------------------------------------------------------- RLS
    section("F. anonymous access (public key)")
    if not anon:
        check("anonymous suite", lambda: skip("SUPABASE_ANON_KEY not set"))
    else:
        pub = create_client(url, anon)

        def anon_read_events():
            rows = pub.table("events").select("id").limit(10).execute().data
            assert rows, "anonymous client read zero events"
            return f"{len(rows)} sampled"

        def anon_no_profiles():
            try:
                rows = pub.table("profiles").select("id,name,handles").limit(1).execute().data
            except Exception as exc:  # noqa: BLE001
                return f"denied ({str(exc)[:50]})"
            assert not rows, f"anonymous read {len(rows)} profile row(s) -- RLS LEAK"
            return "0 rows"

        def anon_no_messages():
            try:
                rows = pub.table("messages").select("id").limit(1).execute().data
            except Exception as exc:  # noqa: BLE001
                return f"denied ({str(exc)[:50]})"
            assert not rows, f"anonymous read {len(rows)} message row(s) -- RLS LEAK"
            return "0 rows"

        def anon_no_attendance():
            try:
                rows = pub.table("attendance").select("user_id").limit(1).execute().data
            except Exception as exc:  # noqa: BLE001
                return f"denied ({str(exc)[:50]})"
            assert not rows, "anonymous read attendance rows -- RLS LEAK"
            return "0 rows"

        check("anonymous can read events", anon_read_events)
        check("anonymous cannot read profiles", anon_no_profiles)
        check("anonymous cannot read messages", anon_no_messages)
        check("anonymous cannot read attendance", anon_no_attendance)
        check("anonymous cannot insert events",
              lambda: expect_error(lambda: pub.table("events").insert({
                  "title": "anon write attempt",
                  "start_at": datetime.now(timezone.utc).isoformat(),
                  "size": "medium", "energy": 0.5,
              }).execute(), "row-level security", "insert"))
        check("anonymous cannot insert messages",
              lambda: expect_error(lambda: pub.table("messages").insert({
                  "event_id": events[0]["id"], "user_id": str(uuid.uuid4()),
                  "body": "anon write attempt",
              }).execute(), "", "insert"))

    # ---------------------------------------------------------------- profiles
    section("G. profiles")
    check("profile rows exist",
          lambda: f"{len(profiles)} profile(s)" if profiles else skip("no accounts yet"))
    check("every profile has a name", lambda: _names_ok(profiles))
    check("interests are canonical", lambda: _interests_ok(profiles))
    check("goals are at most 2 and allowed", lambda: _goals_ok(profiles))
    check("free_slots are allowed", lambda: _free_slots_ok(profiles))
    check("numeric preferences are in range", lambda: _prefs_ok(profiles))

    # ---------------------------------------------------------------- operations
    section("H. operations (service key)")
    check("create event + source row",
          lambda: _create_with_source(db))
    check("archive an event (status update)",
          lambda: _archive_roundtrip(db))
    check("attendance insert then delete",
          lambda: _attendance_roundtrip(db, events, profiles))
    check("message insert then delete",
          lambda: _message_roundtrip(db, events, profiles))
    check("block then unblock",
          lambda: _block_roundtrip(db, profiles))

    # ---------------------------------------------------------------- quality
    section("I. quality report (informational)")
    _quality(db, events, profiles)

    return _finish()


# ================================================================== checks

def _require(value, name):
    assert value, f"{name} is missing"
    return "set"


def _fail(message):
    raise AssertionError(message)


def _table_exists(db, table):
    try:
        db.table(table).select("*").limit(0).execute()
    except Exception as exc:  # noqa: BLE001
        raise AssertionError(f"{table}: {str(exc)[:90]}")
    return "ok"


def _columns_ok(db, table, columns):
    try:
        db.table(table).select(columns).limit(1).execute()
    except Exception as exc:  # noqa: BLE001
        raise AssertionError(f"{table}: {str(exc)[:120]}")
    return f"{len(columns.split(','))} columns"


def _unique_titles(events):
    titles = [e["title"] for e in events]
    dupes = {t for t in titles if titles.count(t) > 1}
    assert not dupes, f"duplicate titles: {list(dupes)[:5]}"
    return f"{len(titles)} unique"


def _non_empty_tags(events):
    empty = [e["title"] for e in events if not e.get("tags")]
    assert not empty, f"{len(empty)} untagged: {empty[:3]}"
    return f"all {len(events)} tagged"


def _tags_ok(events):
    bad = [f"{e['title']}: {t!r}" for e in events
           for t in (e.get("tags") or []) if t not in CANONICAL_TAGS]
    assert not bad, f"invalid: {bad[:5]}"
    return "all canonical"


def _purposes_ok(events):
    bad = [f"{e['title']}: {p}" for e in events
           for p in (e.get("purposes") or []) if p not in PURPOSES]
    assert not bad, f"invalid: {bad[:5]}"
    return "all allowed"


def _size_energy_ok(events):
    for e in events:
        assert e["size"] in SIZES, f"{e['title']}: size {e['size']!r}"
        assert float(e["energy"]) in ENERGIES, f"{e['title']}: energy {e['energy']!r}"
    return "all valid"


def _times_ok(events):
    for e in events:
        start = parse_time(e["start_at"])
        assert start, f"{e['title']}: bad start_at"
        end = parse_time(e.get("end_at"))
        if end:
            assert end >= start, f"{e['title']}: end before start"
    return "all parseable"


def _status_ok(events):
    bad = [e["title"] for e in events if e["status"] not in STATUSES]
    assert not bad, f"unknown status: {bad[:3]}"
    return "all known"


def _sources_ok(db, events):
    rows = db.table("event_sources").select("event_id").execute().data or []
    have = {r["event_id"] for r in rows}
    missing = [e["title"] for e in events if e["id"] not in have]
    assert not missing, f"{len(missing)} without a source row: {missing[:3]}"
    return f"{len(have)} source rows"


def _sources_no_orphans(db, events):
    ids = {e["id"] for e in events}
    rows = db.table("event_sources").select("event_id").execute().data or []
    orphans = [r["event_id"] for r in rows if r["event_id"] not in ids]
    assert not orphans, f"{len(orphans)} source rows point at missing events"
    return "none"


def _culture_pass(events):
    n = sum(1 for e in events if e.get("culture_pass_eligible"))
    assert n > 0, "no event is Culture Pass eligible -- the badge never shows"
    return f"{n} eligible"


def _upcoming_in_future(events):
    now = datetime.now(timezone.utc)
    stale = [e["title"] for e in events
             if e["status"] == "upcoming" and parse_time(e["start_at"]) < now - timedelta(days=1)]
    if stale:
        return f"WARN {len(stale)} upcoming event(s) already past (archive them)"
    return "none stale"


def _arrays_are_lists(db):
    row = db.table("events").select("tags,purposes").not_.is_("tags", "null").limit(1).execute().data
    assert row, "no events to sample"
    tags, purposes = row[0]["tags"], row[0]["purposes"]
    assert isinstance(tags, list), f"tags is {type(tags).__name__}"
    assert isinstance(purposes, list), f"purposes is {type(purposes).__name__}"
    assert all("|" not in str(t) for t in tags), f"glued value in {tags}"
    return f"tags={tags}"


def _empty_arrays(db):
    row = _temp_event(db, tags=[], purposes=[])
    got = db.table("events").select("tags,purposes").eq("id", row["id"]).execute().data[0]
    _delete_event(db, row["id"])
    assert got["tags"] == [], f"tags defaulted to {got['tags']}"
    assert got["purposes"] == [], f"purposes defaulted to {got['purposes']}"
    return "[] and []"


def _long_message_rejected(db, events):
    if not events:
        raise SkipTest("no events")
    return expect_error(
        lambda: db.table("messages").insert({
            "event_id": events[0]["id"],
            "user_id": str(uuid.uuid4()),
            "body": "x" * 1001,
        }).execute(), "", "1001-char message")


def _empty_message_rejected(db, events):
    if not events:
        raise SkipTest("no events")
    return expect_error(
        lambda: db.table("messages").insert({
            "event_id": events[0]["id"],
            "user_id": str(uuid.uuid4()),
            "body": "",
        }).execute(), "", "empty message")


def _duplicate_attendance(db, events, profiles):
    if not events or not profiles:
        raise SkipTest("needs an event and a profile")
    row = {"user_id": profiles[0]["id"], "event_id": events[0]["id"], "status": "going"}
    db.table("attendance").delete().eq("user_id", row["user_id"]).eq("event_id", row["event_id"]).execute()
    db.table("attendance").insert(row).execute()
    try:
        return expect_error(lambda: db.table("attendance").insert(row).execute(),
                            "duplicate", "second join")
    finally:
        db.table("attendance").delete().eq("user_id", row["user_id"]).eq("event_id", row["event_id"]).execute()


def _self_block_rejected(db, profiles):
    if not profiles:
        raise SkipTest("needs a profile")
    me = profiles[0]["id"]
    return expect_error(
        lambda: db.table("blocks").insert({"blocker_id": me, "blocked_id": me}).execute(),
        "", "self block")


def _report_needs_target(db, profiles):
    if not profiles:
        raise SkipTest("needs a profile")
    text = expect_error(
        lambda: db.table("reports").insert({
            "reporter_id": profiles[0]["id"], "reason": "test",
        }).execute(), "", "report with no target")
    return text


def _duplicate_source_rejected(db, events):
    if not events:
        raise SkipTest("no events")
    row = db.table("event_sources").select("*").eq("event_id", events[0]["id"]).limit(1).execute().data
    if not row:
        raise SkipTest("no source row to duplicate")
    existing = row[0]
    return expect_error(
        lambda: db.table("event_sources").insert({
            "event_id": existing["event_id"],
            "source": existing["source"],
            "external_id": existing["external_id"],
            "url": existing["url"],
        }).execute(), "", "duplicate source")


def _names_ok(profiles):
    bad = [p["id"] for p in profiles if not (p.get("name") or "").strip()]
    assert not bad, f"{len(bad)} empty name(s)"
    return "all named"


def _interests_ok(profiles):
    bad = [f"{p.get('name')}: {i}" for p in profiles
           for i in (p.get("interests") or []) if i not in CANONICAL_TAGS]
    assert not bad, f"invalid: {bad[:5]}"
    return "all canonical"


def _goals_ok(profiles):
    for p in profiles:
        goals = p.get("goals") or []
        assert len(goals) <= 2, f"{p.get('name')}: {len(goals)} goals"
        assert set(goals) <= PURPOSES, f"{p.get('name')}: {goals}"
    return "all valid"


def _free_slots_ok(profiles):
    allowed = {"weekday_day", "weekday_eve", "weekend"}
    for p in profiles:
        bad = set(p.get("free_slots") or []) - allowed
        assert not bad, f"{p.get('name')}: {bad}"
    return "all valid"


def _prefs_ok(profiles):
    for p in profiles:
        for field in ("pref_energy", "explore"):
            value = p.get(field)
            if value is not None:
                assert float(value) in ENERGIES, f"{p.get('name')}: {field}={value}"
        price = p.get("max_price")
        if price is not None:
            assert float(price) >= 0, f"{p.get('name')}: max_price={price}"
    return "all in range"


# ================================================================== operations

def _create_with_source(db):
    event = _temp_event(db, tags=["art"], purposes=["social"])
    try:
        db.table("event_sources").insert({
            "event_id": event["id"], "source": "manual",
            "external_id": event["id"], "url": "https://example.com/test",
        }).execute()
        rows = db.table("event_sources").select("id").eq("event_id", event["id"]).execute().data
        assert rows, "source row was not created"
        return "created"
    finally:
        _delete_event(db, event["id"])


def _archive_roundtrip(db):
    event = _temp_event(db)
    try:
        db.table("events").update({"status": "archived"}).eq("id", event["id"]).execute()
        got = db.table("events").select("status").eq("id", event["id"]).execute().data[0]
        assert got["status"] == "archived", f"status is {got['status']}"
        return "archived"
    finally:
        _delete_event(db, event["id"])


def _attendance_roundtrip(db, events, profiles):
    if not events or not profiles:
        raise SkipTest("needs a profile and an event")
    user, event = profiles[0]["id"], events[0]["id"]
    db.table("attendance").delete().eq("user_id", user).eq("event_id", event).execute()
    try:
        db.table("attendance").insert({"user_id": user, "event_id": event, "status": "going"}).execute()
        mid = db.table("attendance").select("status").eq("user_id", user).eq("event_id", event).execute().data
        assert mid and mid[0]["status"] == "going", "insert then read failed"
        db.table("attendance").update({"status": "attended"}).eq("user_id", user).eq("event_id", event).execute()
        done = db.table("attendance").select("status").eq("user_id", user).eq("event_id", event).execute().data
        assert done[0]["status"] == "attended", "status update failed"
        return "going -> attended"
    finally:
        db.table("attendance").delete().eq("user_id", user).eq("event_id", event).execute()


def _message_roundtrip(db, events, profiles):
    if not events or not profiles:
        raise SkipTest("needs a profile and an event")
    row = {"event_id": events[0]["id"], "user_id": profiles[0]["id"], "body": "test message"}
    created = db.table("messages").insert(row).select().execute().data[0]
    try:
        assert created["body"] == "test message", "body did not round-trip"
        return f"id {created['id']}"
    finally:
        db.table("messages").delete().eq("id", created["id"]).execute()


def _block_roundtrip(db, profiles):
    if len(profiles) < 2:
        raise SkipTest("needs two profiles")
    a, b = profiles[0]["id"], profiles[1]["id"]
    db.table("blocks").delete().eq("blocker_id", a).eq("blocked_id", b).execute()
    try:
        db.table("blocks").insert({"blocker_id": a, "blocked_id": b}).execute()
        got = db.table("blocks").select("blocked_id").eq("blocker_id", a).execute().data
        assert any(r["blocked_id"] == b for r in got), "block not stored"
        db.table("blocks").delete().eq("blocker_id", a).eq("blocked_id", b).execute()
        gone = db.table("blocks").select("blocked_id").eq("blocker_id", a).execute().data
        assert not any(r["blocked_id"] == b for r in gone), "unblock failed"
        return "block -> unblock"
    finally:
        db.table("blocks").delete().eq("blocker_id", a).eq("blocked_id", b).execute()


# ================================================================== helpers

def _temp_event(db, start=None, tags=None, purposes=None, size="small",
                energy=0.0, price=0, slots_left=10, status="upcoming",
                end_before_start=False):
    start = start or (datetime.now(timezone.utc) + timedelta(days=7))
    end = start - timedelta(hours=1) if end_before_start else start + timedelta(hours=2)
    row = {
        "title": temp_title(),
        "start_at": start.isoformat(),
        "end_at": end.isoformat(),
        "venue": "test venue",
        "price": price,
        "slots_left": slots_left,
        "size": size,
        "energy": energy,
        "status": status,
        "tags": tags if tags is not None else [],
        "purposes": purposes if purposes is not None else [],
        "culture_pass_eligible": False,
        "raw": {"test": True},
    }
    return db.table("events").insert(row).select().execute().data[0]


def _delete_event(db, event_id):
    try:
        db.table("events").delete().eq("id", event_id).execute()
    except Exception as exc:  # noqa: BLE001
        print(f"    !! cleanup failed for {event_id}: {exc}")


def _quality(db, events, profiles):
    now = datetime.now(timezone.utc)
    past = sum(1 for e in events if parse_time(e["start_at"]) < now)
    untagged = sum(1 for e in events if not e.get("tags"))
    no_image = sum(1 for e in events if not e.get("image_url"))
    no_url = sum(1 for e in events if not e.get("primary_url"))
    placeholder = sum(1 for e in events if "picsum" in (e.get("image_url") or ""))
    unlimited = sum(1 for e in events if (e.get("slots_left") or 0) >= 999)
    print(f"  INFO  events: {len(events)} total, {past} already started")
    print(f"  INFO  untagged {untagged} | no image {no_image} | no primary_url {no_url}")
    print(f"  INFO  picsum placeholder images: {placeholder}  (swap before the demo)")
    print(f"  INFO  'no limit' slot counts (>=999): {unlimited}")
    print(f"  INFO  profiles: {len(profiles)}")
    onboarded = sum(1 for p in profiles if p.get("onboarded_at"))
    print(f"  INFO  onboarded profiles: {onboarded}/{len(profiles)}")
    try:
        n_att = len(db.table("attendance").select("user_id").execute().data or [])
        n_msg = len(db.table("messages").select("id").execute().data or [])
        n_rep = len(db.table("reports").select("id").execute().data or [])
        print(f"  INFO  attendance rows {n_att} | messages {n_msg} | reports {n_rep}")
    except Exception as exc:  # noqa: BLE001
        print(f"  INFO  could not count rows: {exc}")


def _finish():
    print("\n" + "=" * 66)
    print(f"passed {len(passed)} | failed {len(failed)} | skipped {len(skipped)}")
    if failed:
        print("\nfailed:")
        for name in failed:
            print(f"  - {name}")
    print("=" * 66)
    print(MANUAL)
    return 1 if failed else 0


MANUAL = """
MANUAL CHECKS -- need a signed-in session, so they cannot run here.
Two accounts, two SEPARATE browser profiles, on the deployed URL:

  1. join an event          -> attendance row appears, count +1
  2. join it again          -> 23505, no duplicate row
  3. leave                  -> row gone, count -1
  4. send a message         -> the other profile sees it with no reload
  5. message a closed event -> 42501
  6. block the other user   -> they stop appearing in your lists
  7. signed out, open /     -> feed loads, chat asks you to sign in
  8. edit your profile      -> save, reload, value persists
"""


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        sys.exit(2)
