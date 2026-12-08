-- 3rdPace core schema v2 (draft by Syakir for Syauqi) -- paste into the Supabase SQL editor in one go.
-- Fields used by rank_events() and quiz.json must keep these names. Tell Syakir before renaming.
--
-- Design notes
--   * Expired/cancelled events are NOT moved to a separate archive table. They stay in `events` with
--     status = 'archived' or 'cancelled', so attendance, chats and "past events" on profiles keep working.
--   * slots_left is updated by the app without locking. Two people taking the last slot at the same moment
--     can both succeed. Accepted shortcut for the hackathon.
--   * Handles and gallery are visible only to people attending the same event. That rule lives in the app
--     (the Data Manager's is_participant() check), not in a column.
--   * The server uses the service key, so every query in the app must filter by the logged-in user.
--
-- Shared vocabularies (must match quiz.json and the AI Manager's extraction)
--   interests:  see quiz.json
--   purposes:   social, unwind, learning, fun
--   sizes:      small (about 5-15), medium (15-50), large (50+)
--   energy:     0 = chill, 0.5 = mixed, 1 = high-energy
--   free_slots: weekday_day, weekday_eve, weekend

create extension if not exists postgis;
create extension if not exists pg_trgm;

-- Keeps updated_at current on every update
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table profiles (
                          id            uuid primary key references auth.users (id) on delete cascade,
                          name          text not null,
                          school        text,
                          course        text,
                          dob           date,
                          citizenship   text check (citizenship in ('SC', 'PR', 'other')),   -- SG Culture Pass check
                          handles       jsonb not null default '{}',     -- e.g. {"instagram": "..."}; shown to co-attendees only
                          gallery       text[] not null default '{}',    -- optional photo URLs
                          interests     text[] not null default '{}',
    -- quiz: raw answers kept so scoring can be re-tuned without asking users again
                          quiz          jsonb,                           -- e.g. {"q1": "small", "q2": 0, "q3": ["social","fun"], ...}
                          pref_size     text check (pref_size in ('small', 'medium', 'large')),
                          pref_energy   numeric check (pref_energy in (0, 0.5, 1)),
                          goals         text[] not null default '{}'
                check (goals <@ array['social', 'unwind', 'learning', 'fun'] and cardinality(goals) <= 2),
                          explore       numeric check (explore in (0, 0.5, 1)),
                          free_slots    text[] not null default '{}'
                check (free_slots <@ array['weekday_day', 'weekday_eve', 'weekend']),
                          max_price     numeric check (max_price >= 0), -- null = no limit; 0 = free events only
                          location      geography(point, 4326),          -- campus or home area
                          onboarded_at  timestamptz,                     -- set when the quiz is completed
                          created_at    timestamptz not null default now(),
                          updated_at    timestamptz not null default now()
);
create trigger profiles_updated_at before update on profiles
    for each row execute function set_updated_at();

-- Only Singapore school emails can have a profile (backs up the check in the app)
create or replace function enforce_school_email() returns trigger language plpgsql
security definer set search_path = public, auth as $$
declare
user_email text;
begin
select email into user_email from auth.users where id = new.id;
if user_email is null
     or not (lower(user_email) like '%.edu.sg' or lower(split_part(user_email, '@', 2)) in ('u.nus.edu')) then
    raise exception 'Only Singapore school emails can sign up';
end if;
return new;
end $$;
create trigger profiles_school_email before insert on profiles
    for each row execute function enforce_school_email();

-- ---------------------------------------------------------------- events
create table events (
                        id                    uuid primary key default gen_random_uuid(),
                        title                 text not null,
                        description           text,
                        start_at              timestamptz not null,
                        end_at                timestamptz check (end_at is null or end_at >= start_at),
                        venue                 text,
                        location              geography(point, 4326),
                        price                 numeric not null default 0 check (price >= 0),
                        slots_left            int not null default 999 check (slots_left >= 0),
                        tags                  text[] not null default '{}',          -- from quiz.json interests
                        size                  text not null check (size in ('small', 'medium', 'large')),
  energy                numeric not null check (energy in (0, 0.5, 1)),
  purposes              text[] not null default '{}'
                        check (purposes <@ array['social', 'unwind', 'learning', 'fun']),
  culture_pass_eligible boolean not null default false,
  organiser             text,
  image_url             text,                                   -- link to the poster, not hosted by us
  primary_url           text,                                   -- main place to read/book the event
  fetched_at            timestamptz,                            -- when the details were last pulled
  status                text not null default 'upcoming'
                        check (status in ('upcoming', 'cancelled', 'archived')),
  raw                   jsonb,                                  -- original source data
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create trigger events_updated_at before update on events
    for each row execute function set_updated_at();

-- ---------------------------------------------------------------- event_sources
-- One event can be listed in several places after duplicates are merged.
create table event_sources (
                               id          bigint generated always as identity primary key,
                               event_id    uuid not null references events (id) on delete cascade,
                               source      text not null,     -- eventbrite, meetup, culturepass, club_post, manual
                               external_id text,              -- the source's own id, so re-importing doesn't duplicate
                               url         text,
                               unique (event_id, url),
                               unique (source, external_id)
);

-- ---------------------------------------------------------------- attendance
create table attendance (
                            user_id    uuid not null references profiles (id) on delete cascade,
                            event_id   uuid not null references events (id) on delete cascade,
                            status     text not null default 'going' check (status in ('going', 'attended')),
                            created_at timestamptz not null default now(),
                            primary key (user_id, event_id)
);

-- ---------------------------------------------------------------- chat
create table messages (
                          id         bigint generated always as identity primary key,   -- order chat by id, not sent_at
                          event_id   uuid not null references events (id) on delete cascade,
                          user_id    uuid not null references profiles (id) on delete cascade,
                          body       text not null check (length(body) between 1 and 1000),
                          sent_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- safety
create table reports (
                         id               bigint generated always as identity primary key,
                         reporter_id      uuid not null references profiles (id) on delete cascade,
                         reported_user_id uuid references profiles (id) on delete set null,
                         message_id       bigint references messages (id) on delete set null,
                         reason           text,
                         status           text not null default 'open' check (status in ('open', 'reviewed', 'actioned')),
                         created_at       timestamptz not null default now()
);
-- A report must point at a user, a message, or both. Checked only when it is filed, so later
-- deletions (which set these to null) don't break old reports.
create or replace function check_report_target() returns trigger language plpgsql as $$
begin
  if num_nonnulls(new.reported_user_id, new.message_id) = 0 then
    raise exception 'A report needs a reported user or a message';
end if;
return new;
end $$;
create trigger reports_target before insert on reports
    for each row execute function check_report_target();

create table blocks (
                        blocker_id uuid not null references profiles (id) on delete cascade,
                        blocked_id uuid not null references profiles (id) on delete cascade,
                        created_at timestamptz not null default now(),
                        primary key (blocker_id, blocked_id),
                        check (blocker_id <> blocked_id)
);

-- ---------------------------------------------------------------- indexes
create index events_start_at_idx   on events (start_at);
create index events_status_idx     on events (status, start_at);
create index events_tags_idx       on events using gin (tags);
create index events_location_idx   on events using gist (location);
create index events_title_trgm_idx on events using gin (title gin_trgm_ops);   -- duplicate matching
create index messages_event_id_idx on messages (event_id, id);                -- chat refresh
create index attendance_event_idx  on attendance (event_id);
