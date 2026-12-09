import { sb, raise, demoMode } from "./supabase.js";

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

// ---- Session-based helpers (added by Data Manager; not used by the UI yet) ----
function toAttendance(r) {
  return {
    userId: r.user_id,
    eventId: r.event_id,
    status: r.status,
    createdAt: r.created_at,
  };
}

async function currentUserId() {
  const { data: { user } } = await sb.auth.getUser();
  return user?.id ?? null;
}

/** Mark the signed-in user as going. Throws "already saved" if they already joined. */
export async function joinEvent(eventId) {
  if (demoMode) return null;
  const userId = await currentUserId();
  if (!userId) throw new Error("Sign in first.");

  const { data, error } = await sb
    .from("attendance")
    .insert({ user_id: userId, event_id: eventId, status: "going" })
    .select()
    .single();

  raise(error);
  return toAttendance(data);
}

/** Remove the signed-in user from an event (this also revokes chat access). */
export async function leaveEvent(eventId) {
  if (demoMode) return;
  const userId = await currentUserId();
  if (!userId) throw new Error("Sign in first.");

  const { error } = await sb
    .from("attendance")
    .delete()
    .eq("user_id", userId)
    .eq("event_id", eventId);

  raise(error);
}

/** True if the signed-in user is in this event. Returns false when signed out. */
export async function isGoingTo(eventId) {
  if (demoMode) return false;
  const userId = await currentUserId();
  if (!userId) return false;

  const { data, error } = await sb
    .from("attendance")
    .select("status")
    .eq("user_id", userId)
    .eq("event_id", eventId)
    .maybeSingle();

  raise(error);
  return Boolean(data);
}

/** How many people are going. Uses a head request, so no rows are transferred. */
export async function countAttendees(eventId) {
  if (demoMode) return 0;

  const { count, error } = await sb
    .from("attendance")
    .select("*", { count: "exact", head: true })
    .eq("event_id", eventId);

  raise(error);
  return count ?? 0;
}

/**
 * Everyone in an event, with the profile fields the UI is allowed to show.
 * The embedded profile comes back null if RLS hides that user (you are not a
 * co-attendee yet), so filter those out rather than rendering blank names.
 */
export async function listAttendees(eventId) {
  if (demoMode) return [];

  const { data, error } = await sb
    .from("attendance")
    .select("status, profile:profiles(id, name, school, course, interests, handles, gallery)")
    .eq("event_id", eventId);

  raise(error);
  return (data ?? [])
    .filter((row) => row.profile)
    .map((row) => ({ status: row.status, profile: row.profile }));
}

/** Event ids the signed-in user joined. Hydrate them with listEventsByIds(). */
export async function listMyEventIds() {
  if (demoMode) return [];
  const userId = await currentUserId();
  if (!userId) return [];

  const { data, error } = await sb
    .from("attendance")
    .select("event_id, status")
    .eq("user_id", userId);

  raise(error);
  return (data ?? []).map((row) => row.event_id);
}

/** Join if not already in. Returns { joined: true } or { joined: false, reason }. */
export async function ensureGoing(eventId) {
  try {
    await joinEvent(eventId);
    return { joined: true };
  } catch (ex) {
    if (ex.code === "23505") return { joined: true };     // already going
    return { joined: false, reason: ex.message };
  }
}
