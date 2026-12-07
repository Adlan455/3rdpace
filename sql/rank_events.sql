-- Logic Manager (Syakir): ranking function. Run in the Supabase SQL editor after the Data Manager creates the tables.
-- culture_pass is just a badge: it shows the event accepts SG Culture Pass credits. It never filters or changes the score.
-- Ranks for the signed-in user only (auth.uid()), so nobody can see another student's feed.
drop function if exists rank_events(uuid, int);  -- removes the old version that took p_user
create or replace function rank_events(p_limit int default 20)
returns table (event_id uuid, title text, score numeric, reasons text[], culture_pass boolean)
language sql stable as $$
with p as (select * from profiles where id = auth.uid()),
s as (
  select e.id, e.title, e.size, p.pref_size, e.culture_pass_eligible,
    coalesce(p.explore, 0) as explore,
    array(select t from unnest(e.tags) t where t = any(p.interests)) as matched,
    array(select g from unnest(e.purposes) g where g = any(p.goals)) as goals_hit,
    coalesce((select count(*) from unnest(e.tags) t where t = any(p.interests))::numeric
      / nullif((select count(distinct x) from unnest(e.tags || p.interests) x), 0), 0) as interest,
    coalesce(((1 - abs(case e.size when 'small' then 0 when 'medium' then 0.5 else 1 end
            - case p.pref_size when 'small' then 0 when 'medium' then 0.5 else 1 end))
     + (1 - abs(e.energy - p.pref_energy))) / 2, 0.5) as fit,
    case when (case when extract(isodow from e.start_at at time zone 'Asia/Singapore') >= 6
                    then 'weekend'
                    when extract(hour from e.start_at at time zone 'Asia/Singapore') >= 18
                    then 'weekday_eve' else 'weekday_day' end) = any(p.free_slots)
         then 1 else 0.3 end as timing,
    coalesce(greatest(0, 1 - st_distance(e.location, p.location) / 20000.0), 0.5)::numeric
      as nearby
  from events e cross join p
  where e.status = 'upcoming' and e.start_at > now() and e.slots_left > 0
    and (e.price = 0 or p.max_price is null or e.price <= p.max_price)
)
select id, title,
  round((0.35 - 0.15 * explore) * interest + 0.20 * fit
        + 0.15 * (cardinality(goals_hit) > 0)::int + 0.15 * timing + 0.15 * nearby
        + 0.15 * explore * (cardinality(matched) = 0)::int, 3) as score,
  (array_remove(array[
     case when cardinality(matched) > 0 then 'Matches: ' || array_to_string(matched, ', ') end,
     case when cardinality(goals_hit) > 0 then 'Good for ' || case goals_hit[1]
       when 'social' then 'making friends' when 'unwind' then 'unwinding'
       when 'learning' then 'learning a skill' else 'having fun' end end,
     case when size = pref_size then initcap(size) || ' group, like you prefer'
          when fit >= 0.75 then 'The vibe you like' end,
     case when timing = 1 then 'When you''re free' end,
     case when cardinality(matched) = 0 and explore >= 0.5 then 'Something new to try' end],
   null))[1:2] as reasons,
  culture_pass_eligible as culture_pass
from s
order by score desc nulls last
limit p_limit;
$$;
