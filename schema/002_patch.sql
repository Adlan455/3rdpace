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
-- 4. Canonical vocabulary -- MOVED TO 005_consolidate.sql.
--    The tag list that used to sit here was the old 10-value draft ('arts',
--    'games', 'career', ...) and no longer matches quiz.json. It lived here
--    commented out, which meant production carried a 20-value constraint that
--    no file could reproduce. Section 1 of 005 installs the real one, with a
--    guard that names the offending rows instead of failing on a bare CHECK.
--
--    These three lists must stay identical or ranking silently returns
--    nothing:  quiz.json == the DB constraint == Pydantic Literal[...] in ai.py
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 5. Sanity checks after importing.
-- ---------------------------------------------------------------------------
-- select count(*) filter (where cardinality(tags) = 0) as untagged,
--        count(*) as total
-- from events;

-- select id, title from events where slots_left = 999;      -- importer missed some
