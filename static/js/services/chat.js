import { sb, demoMode } from "./supabase.js";

/**
 * Event chat. ASSUMED shape of public.messages: { id, event_id, user_id, body, created_at } (confirm with Syauqi).
 * Needs: Realtime enabled on messages, and RLS so only people going to an event can read or write its messages.
 * If Realtime is not available, subscribe() falls back to refreshing every few seconds.
 */
export const MAX_LEN = 500;
const POLL_MS = 4000;
const demoKey = (eventId) => "3rdpace_demo_chat_" + eventId;
const readDemo = (eventId) => JSON.parse(localStorage.getItem(demoKey(eventId)) || "[]");

export async function listMessages(eventId) {
  if (demoMode) return readDemo(eventId);
  const { data, error } = await sb.from("messages").select("id,user_id,body,created_at")
    .eq("event_id", eventId).order("created_at", { ascending: true }).limit(200);
  if (error) throw error;
  return data;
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
    .select("id,user_id,body,created_at").single();
  if (error) throw error;
  return data;
}

/**
 * onMessage(row) is called for each new message from anyone. Returns a function that stops listening.
 * onMode("live" | "refreshing") reports whether Realtime or the fallback is in use.
 */
export function subscribe(eventId, onMessage, onMode = () => {}) {
  if (demoMode) {
    const seen = new Set(readDemo(eventId).map((m) => m.id));
    const handler = () => readDemo(eventId).filter((m) => !seen.has(m.id)).forEach((m) => { seen.add(m.id); onMessage(m); });
    window.addEventListener("storage", handler);
    onMode("live");
    return () => window.removeEventListener("storage", handler);
  }

  let timer = null;
  let lastAt = new Date().toISOString();
  const startPolling = () => {
    if (timer) return;
    onMode("refreshing");
    timer = setInterval(async () => {
      try {
        const { data } = await sb.from("messages").select("id,user_id,body,created_at")
          .eq("event_id", eventId).gt("created_at", lastAt).order("created_at", { ascending: true });
        (data || []).forEach((m) => { lastAt = m.created_at; onMessage(m); });
      } catch { /* try again next tick */ }
    }, POLL_MS);
  };

  const channel = sb.channel("event-chat-" + eventId)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `event_id=eq.${eventId}` },
      (payload) => { lastAt = payload.new.created_at; onMessage(payload.new); })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onMode("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") startPolling();
    });

  return () => { if (timer) clearInterval(timer); sb.removeChannel(channel); };
}
