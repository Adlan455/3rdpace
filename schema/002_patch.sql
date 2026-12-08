-- 3rdPace -- schema tweaks (002)
--
-- Run order:  001_schema.sql  ->  002_patch.sql  ->  003_rls_policies.sql
--
-- !! This file does NOT enable RLS. Run 003 immediately after it, or every
--    table in public is readable with the anon key. Access control lives in
--    003 on purpose: RLS without policies returns nothing, and policies
--    without RLS do nothing, so the two belong in one file you can read top
--    to bottom.
--
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. Defaults, so an import that omits these does not fail or render nonsense.
--    (Base schema has them NOT NULL with no default: a CSV import without
--    these columns raises an error.)
-- ---------------------------------------------------------------------------
alter table events alter column size   set default 'medium';
alter table events alter column energy set default 0.5;

-- Note: slots_left still defaults to 999 in the base schema. Any event where
-- the import omits it will render "999 slots left". Always supply a value.

-- ---------------------------------------------------------------------------
-- 2. Let a report hide a message immediately, so the button does something.
--    Filtered client-side in messages.js, not by a policy.
-- ---------------------------------------------------------------------------
alter table messages add column if not exists hidden boolean not null default false;

-- ---------------------------------------------------------------------------
-- 3. blocks: the base schema creates it. Keep it (and index it) or drop it --
--    an unused table with no block button is a question you will get on stage.
--    If you drop it, also delete section 8 of 003_rls_policies.sql.
-- ---------------------------------------------------------------------------
create index if not exists blocks_blocked_idx on blocks (blocked_id);
-- drop table if exists blocks;

-- ---------------------------------------------------------------------------
-- 4. Canonical vocabulary. Uncomment only once quiz.json exists, and copy the
--    array from it verbatim. These three lists must be identical or ranking
--    silently returns nothing:
--      quiz.json  ==  this array  ==  Pydantic Literal[...] in ai.py
--    Must be applied BEFORE the first import: adding a CHECK to a table that
--    already holds invalid rows fails.
-- ---------------------------------------------------------------------------
-- alter table events add constraint tags_canonical
--   check (tags <@ array['arts','music','sports','tech','food',
--                        'outdoors','games','volunteering','career','wellness']);
-- alter table profiles add constraint interests_canonical
--   check (interests <@ array['arts','music','sports','tech','food',
--                             'outdoors','games','volunteering','career','wellness']);

-- ---------------------------------------------------------------------------
-- 5. Sanity checks after importing.
-- ---------------------------------------------------------------------------
-- select count(*) filter (where cardinality(tags) = 0) as untagged,
--        count(*) as total
-- from events;

-- select id, title from events where slots_left = 999;      -- importer missed some
