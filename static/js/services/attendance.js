import { sb, raise, demoMode } from "./supabase.js";

/**
 * attendance.js -- who is going to what.
 * Columns: user_id, event_id, status ('going' | 'attended'), created_at
 */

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

/**
 * For callers that need a safe join: join if not already in, then say so.
 * Returns { joined: true } or { joined: false, reason }.
 */
export async function ensureGoing(eventId) {
  try {
    await joinEvent(eventId);
    return { joined: true };
  } catch (ex) {
    if (ex.code === "23505") return { joined: true };     // already going
    return { joined: false, reason: ex.message };
  }
}

/** [{ id, name|null }] for everyone going. name is null when RLS hides them. */
export async function listGoing(eventId) {
    if (demoMode) return [];
    const { data, error } = await sb
        .from("attendance")
        .select("user_id, profile:profiles(id, name)")
        .eq("event_id", eventId);
    raise(error);
    return (data ?? []).map((r) => ({ id: r.user_id, name: r.profile?.name ?? null }));
}

/** Old signature: join(eventId, userId). userId is ignored -- the session decides. */
export async function join(eventId) {
    return ensureGoing(eventId);          // safe to call twice
}

export async function leave(eventId) {
    return leaveEvent(eventId);
}

/** Old name for listMyEventIds(). userId is ignored -- the session decides. */
export async function eventIdsOf() {
    return listMyEventIds();
}