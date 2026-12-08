import { sb, demoMode } from "./supabase.js";

/**
 * "I'm going". ASSUMED shape of public.attendance: { event_id uuid, user_id uuid } (confirm with Syauqi).
 * Names of other attendees come from profiles.name only. Handles are never read here.
 * If RLS hides other people's profile rows, names come back empty and the UI shows only a count.
 */
const DEMO_KEY = "3rdpace_demo_attendance";
const DEMO_PEOPLE = [{ id: "d1", name: "Jun" }, { id: "d2", name: "Nadia" }, { id: "d3", name: "Priya" }];
const readDemo = () => JSON.parse(localStorage.getItem(DEMO_KEY) || "{}");

/** [{ id, name|null }] for everyone going, including the current user. */
export async function listGoing(eventId) {
  if (demoMode) {
    const mine = (readDemo()[eventId] || []).map((id) => ({ id, name: "You" }));
    return [...DEMO_PEOPLE, ...mine];
  }
  const { data, error } = await sb.from("attendance").select("user_id").eq("event_id", eventId);
  if (error) throw error;
  const ids = data.map((r) => r.user_id);
  const names = new Map();
  if (ids.length) {
    const res = await sb.from("profiles").select("id,name").in("id", ids);
    if (!res.error) for (const r of res.data) names.set(r.id, r.name);
  }
  return ids.map((id) => ({ id, name: names.get(id) || null }));
}

export async function join(eventId, userId) {
  if (demoMode) {
    const all = readDemo();
    all[eventId] = [...new Set([...(all[eventId] || []), userId])];
    return localStorage.setItem(DEMO_KEY, JSON.stringify(all));
  }
  const { error } = await sb.from("attendance").insert({ event_id: eventId, user_id: userId });
  if (error && error.code !== "23505") throw error; // 23505 = already joined
}

export async function leave(eventId, userId) {
  if (demoMode) {
    const all = readDemo();
    all[eventId] = (all[eventId] || []).filter((id) => id !== userId);
    return localStorage.setItem(DEMO_KEY, JSON.stringify(all));
  }
  const { error } = await sb.from("attendance").delete().eq("event_id", eventId).eq("user_id", userId);
  if (error) throw error;
}

/** Event ids a user is going to (all dates). Other people's rows may be hidden by RLS, giving []. */
export async function eventIdsOf(userId) {
  if (demoMode) return Object.entries(readDemo()).filter(([, ids]) => ids.includes(userId)).map(([eid]) => eid);
  const { data, error } = await sb.from("attendance").select("event_id").eq("user_id", userId);
  if (error) throw error;
  return data.map((r) => r.event_id);
}
