# 3rdPace — data contract

Read this before creating or editing any CSV that goes into the database.
Everything here is enforced by `import_events.py`, so a file that breaks the
rules fails **before** it writes anything, with the row name in the message.

---

## 1. Array columns

Applies to: `events.tags`, `events.purposes`, `profiles.interests`,
`profiles.goals`, `profiles.free_slots`, `profiles.gallery`.

| Cell content | Stored as | Meaning |
|---|---|---|
| `["art","culture"]` | `text[]` | **required format for a dashboard upload** |
| `["art"]` | `text[]` | one value |
| `[]` | `text[]` | none |
| `{art,culture}` | `text[]` | works through `import_events.py` only — the dashboard rejects it |
| *(blank)* | **NULL → row rejected** | never do this |

Rules:

- Use a **JSON array literal with double quotes around every value**, no spaces.
  This is the only format the Supabase dashboard importer accepts for `text[]`.
- Never blank. Use `[]` when there is nothing.
- Every value must be in the allowed list in section 3.
- `art|culture` is legacy. `import_events.py` still reads it for old files;
  do not use it in anything new.

**If you hand-edit raw CSV text**, a cell containing quotes must be escaped —
this is what the file on disk looks like:

```
"[""art"",""culture""]"
```

Excel and Google Sheets do this for you. A plain text editor does not, and an
unescaped version silently splits the row into extra columns — which shows up
as `null value in column "tags"` on import.

---

## 2. Column names and types

Header must be exactly, in this order:

```
title,description,start_at,end_at,venue,price,slots_left,tags,size,energy,purposes,culture_pass_eligible,organiser,image_url,primary_url
```

| Column | Value format | Notes |
|---|---|---|
| `title` | text | required; also generates the event id |
| `description` | text | may be empty |
| `start_at` | `2026-12-11T19:00:00+08:00` | required; stored as UTC |
| `end_at` | same, or empty | must be ≥ `start_at` |
| `venue` | text | |
| `price` | `0` or `28.50` | number, no `$` |
| `slots_left` | integer | `999` means "no limit" |
| `tags` | array — see §1 | from §3 |
| `size` | `small` \| `medium` \| `large` | |
| `energy` | `0` \| `0.5` \| `1` | |
| `purposes` | array — see §1 | from `social, unwind, learning, fun` |
| `culture_pass_eligible` | `TRUE` / `FALSE` | |
| `organiser` | text | |
| `image_url` | URL | we display it, we do not host it |
| `primary_url` | URL | link back to the source |

---

## 3. Allowed values

**tags** — the 20 values in `quiz.json`, and nothing else:

```
art, photography, music, film, crafts, writing, sports, fitness, outdoors,
dance, gaming, boardgames, food, culture, languages, tech, talks,
volunteering, sustainability, wellness
```

`quiz.json` is the source of truth. If a value is not in it, the row is
rejected. Do not invent synonyms (`arts`, `board_games`, `career` are all
invalid).

**purposes** — `social, unwind, learning, fun`
**size** — `small, medium, large`
**energy** — `0, 0.5, 1` (numbers, not words)

---

## 4. Commands

```powershell
# load a CSV (safe to re-run; ids are derived from the title)
python import_events.py schema/events_seed_1.csv

# prove the database matches the CSV, every column of every row
python verify_seed.py schema/events_seed_1.csv

# repair existing rows if the vocabulary ever drifts
python fix_data.py            # preview
python fix_data.py --apply    # write
```

A good import prints:

```
upserted 20 events
upserted 20 event_sources rows
```

A good check prints:

```
MATCH: every csv row equals its database row, field for field
```

---

## 5. Do not

- Do not import through the Supabase dashboard. It cannot cast CSV text into
  `text[]` and writes NULL, which the NOT NULL constraint rejects. Use the
  script.
- Do not hand-edit rows in the dashboard table editor — the CSV stops being
  true and `verify_seed.py` will report it.
- Do not delete rows from `events`. Archive by setting `status = 'archived'`;
  `attendance` has `on delete cascade`, so deleting an event wipes everyone's
  history for it.
