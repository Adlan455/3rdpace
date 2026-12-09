-- Logic Manager (Syakir): keep events.slots_left in step with attendance (audit item A06).
-- Run in the Supabase SQL editor after schema/001-004.
--
-- Joining ("I'm going") takes one slot; leaving gives it back.
-- Taking a slot is one atomic update with "slots_left > 0", so two people can't both get the last slot:
-- the second join fails with 'Event full' and its attendance row is not saved.
-- security definer: students can't update events themselves (RLS), but this trigger can.

create or replace function attendance_slots() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update events set slots_left = slots_left - 1
     where id = new.event_id and slots_left > 0;
    if not found then
      raise exception 'Event full' using errcode = 'P0001';
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update events set slots_left = slots_left + 1 where id = old.event_id;
    return old;
  end if;
  return null;
end $$;

drop trigger if exists attendance_slots on attendance;
create trigger attendance_slots
  after insert or delete on attendance
  for each row execute function attendance_slots();

-- Check (as the SQL editor): the number should drop by 1 after someone joins and come back when they leave.
--   select title, slots_left from events order by start_at limit 5;
