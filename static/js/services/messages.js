import { sb, raise, demoMode } from "./supabase.js";

/**
 * messages.js -- one chat room per event, open from "I'm going" until the event ends.
 * Columns: id (bigint identity), event_id, user_id, body, sent_at, hidden
 *
 * Ordering is ALWAYS by id, never sent_at: timestamps tie and rows shuffle.
 * Dedupe on id in the caller -- a reconnect can replay the last few inserts.
 */

const MAX_BODY = 1000;

function toMessage(r) {
  return {
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    body: r.body,
    sentAt: r.sent_at,
    hidden: Boolean(r.hidden),
  };
}

/**
 * Chat history.
 *   afterId = 0  -> the most recent 50, oldest-first (first paint)
 *   afterId > 0  -> everything newer than that id, ascending (catch-up)
 */
export async function listMessagesSince(eventId, afterId = 0) {
  if (demoMode) return [];

  if (afterId > 0) {
    const { data, error } = await sb
      .from("messages")
      .select("*")
      .eq("event_id", eventId)
      .eq("hidden", false)
      .gt("id", afterId)
      .order("id", { ascending: true })
      .limit(200);

    raise(error);
    return (data ?? []).map(toMessage);
  }

  const { data, error } = await sb
    .from("messages")
    .select("*")
    .eq("event_id", eventId)
    .eq("hidden", false)
    .order("id", { ascending: false })
    .limit(50);

  raise(error);
  return (data ?? []).reverse().map(toMessage);
}

/** Send a message. Requires an attendance row, or RLS returns 42501. */
export async function sendMessage(eventId, body) {
  if (demoMode) return null;

  const text = (body ?? "").trim();
  if (!text) throw new Error("Message is empty.");
  if (text.length > MAX_BODY) throw new Error(`Keep it under ${MAX_BODY} characters.`);

  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Sign in first.");

  const { data, error } = await sb
    .from("messages")
    .insert({ event_id: eventId, user_id: user.id, body: text })
    .select()
    .single();

  raise(error);          // 42501 here means "join the event first"
  return toMessage(data);
}

/**
 * Live inserts for one event. Returns its own unsubscribe function --
 * call it when the chat screen closes, or you leak a channel per visit.
 */
export function subscribeToEventMessages(eventId, onMessage) {
  if (demoMode) return () => {};

  const channel = sb
    .channel(`messages:${eventId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `event_id=eq.${eventId}` },
      ({ new: row }) => {
        if (!row.hidden) onMessage(toMessage(row));
      }
    )
    .subscribe();

  return () => {
    sb.removeChannel(channel);
  };
}

/**
 * Client-side check for the composer. The database enforces the same window
 * (is_chat_open, end_at + 2h); this just avoids an ugly failed send.
 * Pass the mapped event object from events.js: { start, end }.
 */
export function isChatOpen(event, graceHours = 2) {
  if (!event) return false;
  const end = event.end ? new Date(event.end) : null;
  if (!end || Number.isNaN(end.getTime())) {
    // no end time: database falls back to start + 4h, mirror that
    const start = event.start ? new Date(event.start) : null;
    if (!start || Number.isNaN(start.getTime())) return false;
    return Date.now() < start.getTime() + (4 + graceHours) * 3600_000;
  }
  return Date.now() < end.getTime() + graceHours * 3600_000;
}

/** Report a message; the case is hidden client-side and logged for the team. */
export async function reportMessage(messageId, reason = "reported") {
  if (demoMode) return;
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Sign in first.");

  const { error } = await sb
    .from("reports")
    .insert({ reporter_id: user.id, message_id: messageId, reason });

  raise(error);
}
