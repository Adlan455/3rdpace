import { sb, demoMode } from "./supabase.js";

/**
 * Event shape the UI uses (assumed; map from the real `events` columns in toEvent):
 * { id, title, start (ISO string), end, venue, price (number, 0 = free), slots (number|null), tags: string[] }
 */
const MOCK = [
  { id: "m1", title: "Jazz Night at the Esplanade", start: "2026-12-12T20:00:00+08:00", venue: "Esplanade", price: 0, slots: 12, tags: ["music", "calm"] },
  { id: "m2", title: "Hack Social: Board Games", start: "2026-12-10T18:30:00+08:00", venue: "SIT@Dover", price: 5, slots: 20, tags: ["games", "social"] },
  { id: "m3", title: "Sunrise Run, East Coast Park", start: "2026-12-13T06:30:00+08:00", venue: "East Coast Park", price: 0, slots: null, tags: ["sports", "outdoors"] },
];

// Tolerant mapper: real column names are not confirmed yet (check Syauqi's schema).
function toEvent(r) {
  return {
    id: r.id,
    title: r.title,
    start: r.start_time ?? r.starts_at ?? r.start ?? null,
    end: r.end_time ?? r.ends_at ?? r.end ?? null,
    venue: r.venue ?? "",
    price: r.price ?? 0,
    slots: r.slots ?? null,
    tags: Array.isArray(r.tags) ? r.tags : [],
  };
}

export async function listEvents() {
  if (demoMode) return MOCK;
  const { data, error } = await sb.from("events").select("*").limit(100);
  if (error) throw error;
  return data.map(toEvent).sort((a, b) => String(a.start).localeCompare(String(b.start)));
}
