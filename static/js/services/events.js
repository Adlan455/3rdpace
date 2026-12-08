import { sb, demoMode, raise } from "./supabase.js";

/**
 * Event shape the UI uses (see toEvent for the real `events` columns):
 * { id, title, description, start (ISO), end, venue, price (0 = free), slots (number|null), tags[], size, energy,
 *   purposes[], culturePass, organiser, image, url }
 */
const MOCK = [
<<<<<<< HEAD
  { id: "m1", title: "Jazz Night at the Esplanade", start: "2026-12-12T20:00:00+08:00", venue: "Esplanade", price: 0, slots: 12, tags: ["music"], size: "medium", purposes: ["fun", "social"], culturePass: true },
  { id: "m2", title: "Hack Social: Board Games", start: "2026-12-10T18:30:00+08:00", venue: "SIT@Dover", price: 5, slots: 20, tags: ["games"], size: "small", purposes: ["social", "fun"] },
  { id: "m3", title: "Sunrise Run, East Coast Park", start: "2026-12-13T06:30:00+08:00", venue: "East Coast Park", price: 0, slots: null, tags: ["sports", "outdoors"], size: "medium", purposes: ["unwind", "social"] },
  { id: "m4", title: "Film Photography Walk, Tiong Bahru", start: "2026-12-12T09:00:00+08:00", venue: "Tiong Bahru", price: 0, slots: 15, tags: ["arts"], size: "small", purposes: ["social", "learning"], culturePass: true },
  { id: "m5", title: "Zine-Making Workshop", start: "2026-12-12T14:00:00+08:00", venue: "National Library", price: 8, slots: 18, tags: ["arts"], size: "small", purposes: ["learning", "unwind"] },
  { id: "m6", title: "Beach Cleanup, Changi", start: "2026-12-19T08:00:00+08:00", venue: "Changi Beach", price: 0, slots: 60, tags: ["volunteering", "outdoors"], size: "large", purposes: ["social"] },
=======
  { id: "m1", title: "Jazz Night at the Esplanade", start_at: "2026-12-12T20:00:00+08:00", venue: "Esplanade", price: 0, slots: 12, tags: ["music", "calm"] },
  { id: "m2", title: "Hack Social: Board Games", start_at: "2026-12-10T18:30:00+08:00", venue: "SIT@Dover", price: 5, slots: 20, tags: ["games", "social"] },
  { id: "m3", title: "Sunrise Run, East Coast Park", start_at: "2026-12-13T06:30:00+08:00", venue: "East Coast Park", price: 0, slots: null, tags: ["sports", "outdoors"] },
>>>>>>> origin/main
];

// Maps a row of the real `events` table to the UI shape.
export function toEvent(r) {
  return {
    id: r.id,
    title: r.title,
<<<<<<< HEAD
    description: r.description ?? "",
    start: r.start_at,
    end: r.end_at ?? null,
    venue: r.venue ?? "",
    price: Number(r.price ?? 0),
    slots: r.slots_left ?? null,
=======
    start: r.start_at,
    end: r.end_at,
    venue: r.venue ?? "",
    price: r.price ?? 0,
    slots: r.slots_left,
>>>>>>> origin/main
    tags: Array.isArray(r.tags) ? r.tags : [],
    size: r.size ?? null,
    energy: r.energy ?? null,
    purposes: Array.isArray(r.purposes) ? r.purposes : [],
    culturePass: !!r.culture_pass_eligible,
    organiser: r.organiser ?? "",
    image: r.image_url ?? null,
    url: r.primary_url ?? null,
  };
}

// Fill the optional fields so the demo data has the same shape as real rows.
// Demo only: the real database owns slots_left. In demo mode, take off the places the demo user has booked.
const demoTaken = (id) => (JSON.parse(localStorage.getItem("3rdpace_demo_attendance") || "{}")[id] || []).length;
const withDemoSlots = (e) => (e.slots == null ? e : { ...e, slots: Math.max(0, e.slots - demoTaken(e.id)) });

const normalise = (e) => ({ description: "", end: null, size: null, energy: null, purposes: [], culturePass: false, organiser: "", image: null, url: null, ...e });

const byStart = (a, b) => (Date.parse(a.start) || 0) - (Date.parse(b.start) || 0);

export async function listEvents() {
<<<<<<< HEAD
  if (demoMode) return MOCK.map(withDemoSlots).map(normalise).sort(byStart);
  const { data, error } = await sb.from("events").select("*").eq("status", "upcoming").order("start_at").limit(100);
  if (error) throw error;
  return data.map(toEvent).sort(byStart);
}

export async function getEvent(id) {
  if (demoMode) {
    const hit = MOCK.find((e) => e.id === id);
    if (!hit) throw new Error("Event not found.");
    return normalise(withDemoSlots(hit));
  }
  const { data, error } = await sb.from("events").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Event not found.");
  return toEvent(data);
}

/** Events by id, any status. Used for a profile's past events. */
export async function getEventsByIds(ids) {
  if (!ids.length) return [];
  if (demoMode) return MOCK.filter((e) => ids.includes(e.id)).map(normalise).sort(byStart);
  const { data, error } = await sb.from("events").select("*").in("id", ids);
  if (error) throw error;
  return data.map(toEvent).sort(byStart);
=======
  if (demoMode) return MOCK;
  const { data, error } = await sb.from("events").neq("status","archived").gte("start_at", new Date().toISOString()).order("start_at", { ascending: true }).select("*").limit(100);
  if (error){raise(error)};
  //return data.map(toEvent).sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  return(data ?? []).map(toEvent);
>>>>>>> origin/main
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