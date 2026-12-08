import { sb, demoMode, raise } from "./supabase.js";

/**
 * Event shape the UI uses (assumed; map from the real `events` columns in toEvent):
 * { id, title, start (ISO string), end, venue, price (number, 0 = free), slots (number|null), tags: string[] }
 */
const MOCK = [
  { id: "m1", title: "Jazz Night at the Esplanade", start_at: "2026-12-12T20:00:00+08:00", venue: "Esplanade", price: 0, slots: 12, tags: ["music", "calm"] },
  { id: "m2", title: "Hack Social: Board Games", start_at: "2026-12-10T18:30:00+08:00", venue: "SIT@Dover", price: 5, slots: 20, tags: ["games", "social"] },
  { id: "m3", title: "Sunrise Run, East Coast Park", start_at: "2026-12-13T06:30:00+08:00", venue: "East Coast Park", price: 0, slots: null, tags: ["sports", "outdoors"] },
];

// Tolerant mapper: real column names are not confirmed yet (check Syauqi's schema).
function toEvent(r) {
  return {
    id: r.id,
    title: r.title,
    start: r.start_at,
    end: r.end_at,
    venue: r.venue ?? "",
    price: r.price ?? 0,
    slots: r.slots_left,
    tags: Array.isArray(r.tags) ? r.tags : [],
  };
}

export async function listEvents() {
  if (demoMode) return MOCK;
  const { data, error } = await sb.from("events").neq("status","archived").gte("start_at", new Date().toISOString()).order("start_at", { ascending: true }).select("*").limit(100);
  if (error){raise(error)};
  //return data.map(toEvent).sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  return(data ?? []).map(toEvent);
}

export async function getEvents(eventId) {
    if (demoMode) return MOCK[1];
    const { data, error } = await sb.from("events").eq("id", String(eventId)).select("*")
    if (error){raise(error)};
    return(data ?? []).map(toEvent);
}

export async function listEventsByIds(ids){
    if (!ids?.length){return []};

    const { data, error } = await sb.from("events").select("*").in("id", ids.map(String));
    if (error){raise(error)};
    return(data ?? []).map(toEvent);
}