import { sb, demoMode } from "./supabase.js";

/**
 * Event chat. Real shape of public.messages: { id bigint, event_id, user_id, body, sent_at, hidden }.
 * The UI reads `created_at`, so rows from the database are mapped by norm() below.
 * Needs: Realtime enabled on messages, and RLS so only people going to an event can read or write its messages.
 * If Realtime is not available, subscribe() falls back to refreshing every few seconds.
 */
export const MAX_LEN = 500;
const POLL_MS = 4000;
const COLS = "id,user_id,body,sent_at,hidden";
const norm = (r) => ({ ...r, created_at: r.sent_at ?? r.created_at });
const visible = (r) => !r.hidden;
const demoKey = (eventId) => "3rdpace_demo_chat_" + eventId;
const readDemo = (eventId) => JSON.parse(localStorage.getItem(demoKey(eventId)) || "[]");

export async function listMessages(eventId) {
  if (demoMode) return readDemo(eventId);
    // Newest window, then flipped back to chat order: ascending + limit returns
    // the OLDEST rows, so a busy room would never show the latest messages.
    const { data, error } = await sb.from("messages").select(COLS)
        .eq("event_id", eventId).order("id", { ascending: false }).limit(200);
  if (error) throw error;
    return data.reverse().map(norm).filter(visible);
}

export async function sendMessage(eventId, userId, body) {
  const text = body.trim().slice(0, MAX_LEN);
  if (!text) throw new Error("Write something first.");
  if (demoMode) {
    const row = { id: "m" + Date.now(), user_id: userId, body: text, created_at: new Date().toISOString() };
    localStorage.setItem(demoKey(eventId), JSON.stringify([...readDemo(eventId), row]));
    return row;
  }
  const { data, error } = await sb.from("messages").insert({ event_id: eventId, user_id: userId, body: text })
    .select(COLS).single();
  if (error) throw error;
  return norm(data);
}

/**
 * onMessage(row) is called for each new message from anyone. Returns a function that stops listening.
 * onMode("live" | "refreshing") reports whether Realtime or the fallback is in use.
 */
export function subscribe(eventId, onMessage, onMode = () => {}, history = null) {
  if (demoMode) {
    const seen = new Set(readDemo(eventId).map((m) => m.id));
    const handler = () => readDemo(eventId).filter((m) => !seen.has(m.id)).forEach((m) => { seen.add(m.id); onMessage(m); });
    window.addEventListener("storage", handler);
    onMode("live");
    return () => window.removeEventListener("storage", handler);
  }

  let timer = null;
    // messages.id is a bigint that only grows, so it orders chat reliably.
    // history.highestId is filled by the caller as the first page renders, so a
  // poller that takes over later resumes AFTER what is already on screen
  // instead of replaying the whole room as if it were new.
  let lastId = 0;
  const startPolling = () => {
    if (timer) return;
    if (history) lastId = Math.max(lastId, Number(history.highestId) || 0);
    onMode("refreshing");
    timer = setInterval(async () => {
      try {
        const { data } = await sb.from("messages").select(COLS)
          .eq("event_id", eventId).gt("id", lastId).order("id", { ascending: true });
        (data || []).forEach((m) => { lastId = Math.max(lastId, m.id); if (visible(m)) onMessage(norm(m)); });
      } catch { /* try again next tick */ }
    }, POLL_MS);
  };

  const channel = sb.channel("event-chat-" + eventId)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `event_id=eq.${eventId}` },
      (payload) => { lastId = Math.max(lastId, payload.new.id); if (visible(payload.new)) onMessage(norm(payload.new)); })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onMode("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") startPolling();
    });

  return () => { if (timer) clearInterval(timer); sb.removeChannel(channel); };
}


/**
 * Client-side mirror of is_chat_open(): the room stays open until two hours
 * after end_at, or start + 6h when there is no end time. The database is the
 * real gate; this only keeps the composer honest.
 * Pass the mapped event from events.js: { start, end }.
 */
export function isChatOpen(event, graceHours = 2) {
    if (!event) return false;
    const end = event.end ? new Date(event.end) : null;
    if (!end || Number.isNaN(end.getTime())) {
        const start = event.start ? new Date(event.start) : null;
        if (!start || Number.isNaN(start.getTime())) return false;
        return Date.now() < start.getTime() + (4 + graceHours) * 3600_000;
    }
    return Date.now() < end.getTime() + graceHours * 3600_000;
}