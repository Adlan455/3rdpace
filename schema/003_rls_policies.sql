-- 3rdPace -- RLS policies (003)
-- Run in the Supabase SQL Editor AFTER 001_schema.sql and 002_patch.sql.
-- Safe to re-run: every policy is dropped before it is recreated.
--
-- Model: the browser holds the public anon key, so RLS is the ONLY thing
-- between a stranger and your data. The Flask server holds the secret key,
-- which bypasses RLS, and is used for imports only -- never in a browser.
--
-- Rule of thumb when debugging: an empty result and a denied result look
-- identical to the client. Check pg_policies first, not the UI.

-- ---------------------------------------------------------------------------
-- 0. Enable RLS (idempotent)
-- ---------------------------------------------------------------------------
alter table profiles      enable row level security;
alter table events        enable row level security;
alter table event_sources enable row level security;
alter table attendance    enable row level security;
alter table messages      enable row level security;
alter table reports       enable row level security;
alter table blocks        enable row level security;  -- delete if you dropped it

-- ---------------------------------------------------------------------------
-- 1. Table privileges. RLS filters rows; these decide whether a role may
--    touch the table at all. Both are needed.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on events, event_sources to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Helper functions.
--    security definer = the body runs with the owner's rights, bypassing RLS,
--    so a policy on messages can look at attendance without recursing.
-- ---------------------------------------------------------------------------
create or replace function public.is_attending(ev uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from attendance where event_id = ev and user_id = auth.uid()
  );
$$;

create or replace function public.shares_event(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from attendance a
    join attendance b on a.event_id = b.event_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. events -- public listings, readable signed out so the landing page works
-- ---------------------------------------------------------------------------
drop policy if exists events_read on events;
create policy events_read on events
  for select to anon, authenticated using (true);

drop policy if exists sources_read on event_sources;
create policy sources_read on event_sources
  for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- 4. profiles -- yourself, plus people you are attending an event with
-- ---------------------------------------------------------------------------
drop policy if exists profiles_read_self on profiles;
create policy profiles_read_self on profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists profiles_read_coattendee on profiles;
create policy profiles_read_coattendee on profiles
  for select to authenticated using (public.shares_event(id));

drop policy if exists profiles_insert_self on profiles;
create policy profiles_insert_self on profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists profiles_update_self on profiles;
create policy profiles_update_self on profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- 5. attendance -- readable to signed-in users (needed for counts and for
--    "who is going"), writable only by the owner of the row
-- ---------------------------------------------------------------------------
drop policy if exists attendance_read on attendance;
create policy attendance_read on attendance
  for select to authenticated using (true);

drop policy if exists attendance_insert_self on attendance;
create policy attendance_insert_self on attendance
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists attendance_update_self on attendance;
create policy attendance_update_self on attendance
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists attendance_delete_self on attendance;
create policy attendance_delete_self on attendance
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 6. messages -- only for people attending that event.
--    `hidden` is filtered client-side so a reported message disappears
--    immediately without a moderation queue.
-- ---------------------------------------------------------------------------
drop policy if exists messages_read_participant on messages;
create policy messages_read_participant on messages
  for select to authenticated using (public.is_attending(event_id));

drop policy if exists messages_insert_participant on messages;
create policy messages_insert_participant on messages
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_attending(event_id));

drop policy if exists messages_delete_own on messages;
create policy messages_delete_own on messages
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 7. reports -- file your own, read your own. Nobody reads anyone else's.
-- ---------------------------------------------------------------------------
drop policy if exists reports_insert_self on reports;
create policy reports_insert_self on reports
  for insert to authenticated with check (reporter_id = auth.uid());

drop policy if exists reports_read_self on reports;
create policy reports_read_self on reports
  for select to authenticated using (reporter_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 8. blocks -- delete this section if you dropped the table
-- ---------------------------------------------------------------------------
drop policy if exists blocks_read on blocks;
create policy blocks_read on blocks
  for select to authenticated
  using (blocker_id = auth.uid() or blocked_id = auth.uid());

drop policy if exists blocks_insert on blocks;
create policy blocks_insert on blocks
  for insert to authenticated with check (blocker_id = auth.uid());

drop policy if exists blocks_delete on blocks;
create policy blocks_delete on blocks
  for delete to authenticated using (blocker_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 9. Tell PostgREST to reload its cache (prevents confusing 404 column
--    errors right after a schema change)
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';


-- ===========================================================================
-- TESTS -- copy these out of the comment block and run them one at a time
-- ===========================================================================
--
-- A. Signed out (the public anon key, i.e. a stranger with your URL)
--
--   set role anon;
--   select count(*) from events;      -- expect 20
--   select count(*) from profiles;    -- expect: permission denied (good)
--   reset role;
--
-- B. Signed in, as a real user. Get the uuid first:
--   select id, name from profiles;
--
--   begin;
--   select set_config('request.jwt.claims',
--     '{"sub":"<paste-a-profile-uuid-here>","role":"authenticated"}', true);
--   set role authenticated;
--   select id, name from profiles;    -- self + co-attendees only
--   select count(*) from messages;    -- only events that user joined
--   rollback;
--
-- C. After any policy change, confirm what is actually installed:
--   select tablename, policyname, cmd, roles from pg_policies
--   where schemaname = 'public' order by tablename, cmd;
--
-- Symptom guide
--   insert into messages returns 42501  -> no attendance row for that event
--   feed is empty but events has rows   -> events_read missing the anon role
--   profile page blank after sign-in    -> no profiles row was created;
--                                          call profiles.upsertMe() after verifyOtp
