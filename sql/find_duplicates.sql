-- Logic Manager (Syakir): list likely duplicate events to merge (Day 3).
-- needs: create extension if not exists pg_trgm;
select a.id as keep_id, b.id as dup_id, a.title, b.title as dup_title,
       round(similarity(a.title, b.title)::numeric, 2) as title_sim
from events a
join events b on a.id < b.id
 and (a.start_at at time zone 'Asia/Singapore')::date = (b.start_at at time zone 'Asia/Singapore')::date
 and (a.venue = b.venue or st_dwithin(a.location, b.location, 200))   -- same venue or within 200 m
where similarity(a.title, b.title) > 0.5
order by title_sim desc;
