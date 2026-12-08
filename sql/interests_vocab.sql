-- Interest vocabulary: move from the old 10 tags to the 20 in static/quiz.json.
-- For Syauqi to run in the Supabase SQL editor. Order matters: remap the data first,
-- or adding the new constraint fails on existing rows.
--
-- Old -> new:  arts -> art,  career -> talks,  games -> gaming.
-- music, outdoors, sports, food, tech, volunteering, wellness keep their names.
-- Nabil: please review event tags afterwards ('arts' could also mean photography or crafts,
-- 'games' could also mean boardgames).

begin;

create or replace function pg_temp.remap_tags(tags text[]) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct case t when 'arts' then 'art' when 'career' then 'talks'
                                            when 'games' then 'gaming' else t end), '{}')
  from unnest(tags) t;
$$;

update profiles set interests = pg_temp.remap_tags(interests) where interests && array['arts', 'career', 'games'];
update events   set tags      = pg_temp.remap_tags(tags)      where tags      && array['arts', 'career', 'games'];

alter table profiles drop constraint if exists interests_canonical;
alter table profiles add constraint interests_canonical
  check (interests <@ array['art', 'photography', 'music', 'film', 'crafts', 'writing', 'sports', 'fitness', 'outdoors', 'dance', 'gaming', 'boardgames', 'food', 'culture', 'languages', 'tech', 'talks', 'volunteering', 'sustainability', 'wellness']);

-- If events.tags has a similar check constraint, replace it the same way.
-- Find it with:  select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'events'::regclass;

commit;

-- Check:
--   select distinct unnest(tags) from events;       -- every value is in the 20
--   select distinct unnest(interests) from profiles;
