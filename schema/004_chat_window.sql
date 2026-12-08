-- 3rdPace -- chat window (004)
--
-- Run order: 001_schema.sql -> 002_patch.sql -> 003_rls_policies.sql -> this file
-- Safe to re-run.
--
-- WHY THIS EXISTS
--   Without it, a message can be posted into an event that ended in 2026,
--   forever. 003 gates writes on "are you attending", which never changes
--   after the event. This file adds the missing condition: the room is open
--   only until two hours after the event ends, so people can still say
--   "where are we going after" and nothing beyond that.
--
--   Reads are deliberately NOT restricted -- history stays visible, which is
--   what makes "past events" on a profile meaningful instead of a dead link.

-- ---------------------------------------------------------------------------
-- 1. The rule. coalesce() matters: end_at is nullable, and `now() < null`
--    evaluates to null, which fails the policy and would leave any event
--    without an end time permanently locked. Such an event is treated as
--    four hours long.
-- ---------------------------------------------------------------------------
create or replace function public.is_chat_open(ev uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from events
    where id = ev
      and now() < coalesce(end_at, start_at + interval '4 hours') + interval '2 hours'
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Same policy as 003, plus the time condition.
-- ---------------------------------------------------------------------------
drop policy if exists messages_insert_participant on messages;
create policy messages_insert_participant on messages
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_attending(event_id)
    and public.is_chat_open(event_id)
  );

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 3. Verify. Every upcoming event should be true; anything that ended more
--    than two hours ago should be false.
--
--   select title, start_at, public.is_chat_open(id) as chat_open
--   from events order by start_at;
--
--    If everything is false, every send will fail with 42501 and it will look
--    like a JavaScript bug. Check this query first.
-- ---------------------------------------------------------------------------
