-- 3rdPace -- consolidated data-layer fixes (005)
--
-- Run order:  001_schema.sql -> 002_patch.sql -> 003_rls_policies.sql
--             -> 004_chat_window.sql -> THIS FILE
-- Safe to re-run. Wrapped in one transaction: either all of it lands or none
-- of it does, so a failure never leaves the database half-migrated.
--
-- WHY THIS FILE EXISTS
--   Between 002 and 004 some fixes were applied straight into the Supabase SQL
--   editor and never written back to a file. A rebuild from schema/ therefore
--   produced a DIFFERENT database than the one being demoed. This file is the
--   delta between "what the files say" and "what production actually is".
--
-- WHAT IT FIXES
--   D01  events.tags / profiles.interests locked to the 20 quiz.json values
--        (002 section 4 still shows the old 10-tag list -- now a pointer here)
--   D08  public.public_profiles -- the narrow view the feed and profile page
--        should read instead of profiles
--   D04  report_message() -- files the report AND hides the message in one
--        atomic call. `hidden` becomes server-write-only.
--   D03b messages replica identity = full, so the realtime UPDATE payload
--        carries `hidden` (without this, hiding a message can inject an empty
--        bubble into every other open chat)
--   D06  an index so listMyReports() does not scan reports
--
-- WHAT IS DELIBERATELY NOT HERE (it already exists, adding it would be a
-- second conflicting rule rather than a fix)
--   D05 deleteMyMessage -> 003 has messages_delete_own
--   D06 listMyReports   -> 003 has reports_read_self
--   D07 markAttended    -> 003 has attendance_update_self
--   Chat time window    -> 004 owns messages_insert_participant. Untouched.
--
-- AFTER RUNNING: static/js/services/messages.js reportMessage() must call the
-- RPC. The old `.from("reports").insert()` still succeeds but no longer hides
-- anything, because messages has no UPDATE policy at all (by design).
-- Snippet is at the bottom of this file.

begin;

-- ===========================================================================
-- 1. D01 -- one vocabulary, enforced by the database
--
--    quiz.json -> interests[] is the single source of truth. If a tag is added
--    there, it must be added here AND to the AI Manager's Literal[...] in the
--    same commit, or extraction starts rejecting rows the UI already shows.
--
--    The guard below runs BEFORE the constraints, because adding a CHECK to a
--    table that already holds bad rows fails with a useless message.
--    Note `x is null or ...`: `<@` lets a NULL element through (the comparison
--    evaluates to NULL, which a CHECK treats as pass). Spelling it out closes
--    that hole, so {art,NULL} is caught here rather than silently stored.
-- ===========================================================================
do $$
declare
  vocab        text[] := array[
    'art','photography','music','film','crafts','writing',
    'sports','fitness','outdoors','dance','gaming','boardgames',
    'food','culture','languages','tech','talks','volunteering',
    'sustainability','wellness'
  ];
  bad_events   text;
  bad_profiles text;
begin
  select string_agg(distinct coalesce(t, '<NULL>'), ', ') into bad_events
    from events e, unnest(e.tags) as t
   where t is null or t <> all (vocab);

  select string_agg(distinct coalesce(i, '<NULL>'), ', ') into bad_profiles
    from profiles p, unnest(p.interests) as i
   where i is null or i <> all (vocab);

  if bad_events is not null then
    raise exception
      'events.tags holds values outside quiz.json: %. Clean them first (python fix_data.py --apply), then re-run 005.',
      bad_events;
  end if;

  if bad_profiles is not null then
    raise exception
      'profiles.interests holds values outside quiz.json: %. Fix the rows, then re-run 005.',
      bad_profiles;
  end if;
end $$;

-- Drop-then-add keeps this idempotent and revalidates on every run, which is
-- what you want: a rename in quiz.json should fail loudly here, not at import.
alter table events   drop constraint if exists tags_canonical;
alter table events   add  constraint tags_canonical
  check (tags <@ array[
    'art','photography','music','film','crafts','writing',
    'sports','fitness','outdoors','dance','gaming','boardgames',
    'food','culture','languages','tech','talks','volunteering',
    'sustainability','wellness'
  ]);

alter table profiles drop constraint if exists interests_canonical;
alter table profiles add  constraint interests_canonical
  check (interests <@ array[
    'art','photography','music','film','crafts','writing',
    'sports','fitness','outdoors','dance','gaming','boardgames',
    'food','culture','languages','tech','talks','volunteering',
    'sustainability','wellness'
  ]);

-- ===========================================================================
-- 2. Backstop for 002 (so this file alone repairs a database where 002 was
--    skipped). Both are no-ops on production today.
-- ===========================================================================
alter table messages add column if not exists hidden boolean not null default false;
create index if not exists blocks_blocked_idx on blocks (blocked_id);

-- ===========================================================================
-- 3. D03b -- realtime payloads must carry the whole row
--
--    The chat hides a message with an UPDATE. Postgres sends only the primary
--    key in UPDATE payloads by default, so every other open client receives a
--    row with no `body` and `hidden === undefined` -- and messages.js appends
--    it as an empty bubble. `full` sends the whole new row instead.
--    Cost is more WAL; irrelevant at this size.
-- ===========================================================================
alter table messages replica identity full;

-- ===========================================================================
-- 4. D08 -- public_profiles, the only profile shape the UI may read
--
--    Deliberately narrower than profiles: no dob, no quiz answers, no email
--    (which lives in auth.users anyway). security_invoker = true means the
--    caller's RLS applies to the underlying table, so the view shows yourself
--    + people you are attending something with, and nothing else.
--    Rebuild instead of CREATE OR REPLACE so a stray hand-made version of the
--    view with different columns cannot block the paste.
-- ===========================================================================
drop view if exists public.public_profiles;
create view public.public_profiles
  with (security_invoker = true) as
select id, name, school, course, interests, gallery, handles
  from public.profiles;

revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

-- ===========================================================================
-- 5. D04 -- report a message, and make it disappear
--
--    One call does both writes, so the report can never exist without the
--    message being hidden, and a client crash between the two cannot leave the
--    room showing exactly what someone just reported.
--
--    Why a function instead of a policy: the alternative is an UPDATE policy
--    on messages, which lets any participant flip `hidden` on any message in
--    any event they attend -- no report required. With no UPDATE policy the
--    only writer of `hidden` is this function, and it is auditable row by row
--    in reports.
--
--    Trade-off, stated plainly: any attendee can hide any message in a room
--    they are in, and it hides for everyone, not just them. That is the same
--    semantics as the planned `messages_hide_reported` policy -- display-level
--    only, the row and the report both survive -- and it is the honest
--    hackathon version of moderation. Per-viewer hiding would be a
--    `hidden_for uuid[]` column and is post-submission.
-- ===========================================================================
create or replace function public.report_message(
  p_message_id bigint,
  p_reason     text default 'reported'
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event  uuid;
  v_author uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select m.event_id, m.user_id
    into v_event, v_author
    from messages m
   where m.id = p_message_id;

  if v_event is null then
    raise exception 'Message % does not exist', p_message_id using errcode = '42501';
  end if;

  -- You can only report what was said in a room you are actually in.
  if not exists (
    select 1 from attendance
     where event_id = v_event and user_id = auth.uid()
  ) then
    raise exception 'You are not in this event' using errcode = '42501';
  end if;

  -- One report per person per message: tap twice, one row, no error.
  insert into reports (reporter_id, reported_user_id, message_id, reason)
  select auth.uid(),
         v_author,
         p_message_id,
         left(coalesce(nullif(trim(p_reason), ''), 'reported'), 200)
   where not exists (
     select 1 from reports
      where reporter_id = auth.uid() and message_id = p_message_id
   );

  update messages set hidden = true where id = p_message_id;
end $$;

-- Default EXECUTE is granted to PUBLIC on every new function; take it away or
-- anon can call it without a JWT (the auth.uid() guard would catch it, but the
-- error would be a confusing 42501 rather than a clean permission denial).
revoke all on function public.report_message(bigint, text) from public, anon;
grant execute on function public.report_message(bigint, text) to authenticated;

-- ===========================================================================
-- 6. D06 -- listMyReports() filters by reporter and sorts newest first
-- ===========================================================================
create index if not exists reports_reporter_idx
  on reports (reporter_id, created_at desc);

-- ===========================================================================
-- 7. Self-check. Fails the transaction instead of leaving you guessing.
-- ===========================================================================
do $$
declare
  n    int;
  defs text;
begin
  select count(*) into n
    from pg_constraint
   where conname in ('tags_canonical', 'interests_canonical');

  if n <> 2 then
    raise exception 'expected 2 vocabulary constraints, found %', n;
  end if;

  select string_agg(pg_get_constraintdef(oid), ' ') into defs
    from pg_constraint
   where conname in ('tags_canonical', 'interests_canonical');

  -- 20 literals x 2 constraints x 2 quote characters each.
  if (length(defs) - length(replace(defs, '''', ''))) <> 80 then
    raise exception
      'vocabulary constraints do not hold 20 values each -- expected 80 quote characters, found %',
      (length(defs) - length(replace(defs, '''', '')));
  end if;

  if not exists (select 1 from pg_views
                  where schemaname = 'public' and viewname = 'public_profiles') then
    raise exception 'public.public_profiles was not created';
  end if;

  if not exists (select 1 from pg_proc
                  where proname = 'report_message'
                    and pronamespace = 'public'::regnamespace) then
    raise exception 'public.report_message was not created';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- ===========================================================================
-- 8. VERIFY BY HAND (copy out of the comment block)
--
--   -- constraints and their exact definitions
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--    where conname in ('tags_canonical', 'interests_canonical');
--
--   -- messages must have NO update policy: that is what makes `hidden`
--   -- server-write-only. Expect zero rows.
--   select policyname from pg_policies
--    where schemaname = 'public' and tablename = 'messages' and cmd = 'UPDATE';
--
--   -- the view, signed in as a real user
--   select id, name, school from public.public_profiles limit 5;
-- ===========================================================================
-- 9. REQUIRED CLIENT CHANGE -- static/js/services/messages.js
--
--   export async function reportMessage(messageId, reason = "reported") {
--     if (demoMode) return;
--     const { error } = await sb.rpc("report_message", {
--       p_message_id: messageId,
--       p_reason: reason,
--     });
--     raise(error);
--   }
--
--   Optional, 3 lines: make the message vanish for everyone who is watching,
--   instead of staying on screen until refresh. In the realtime handler that
--   already reads `row.hidden` (messages.js ~line 92):
--
--     if (row.hidden) return onMessageHidden?.(row.id);
--     onMessage(toMessage(row));
--
--   ...with onMessageHidden wired to remove that id from the rendered list.
-- ===========================================================================
