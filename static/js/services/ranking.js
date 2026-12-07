import { sb, demoMode } from "./supabase.js";
import { getQuiz } from "./quiz.js";
import { listEvents, toEvent } from "./events.js";

/**
 * Feed ranking.
 *
 * Real mode: the browser calls the database function  rank_events(p_limit)  while the student is signed in.
 * No user id is sent. The function works out who is asking from the sign-in token (auth.uid()), so a student
 * can never request someone else's feed.
 *
 * Expected rows from rank_events (one per event, best first):
 *   the events columns (id, title, start_at, ... or the same fields under "event"),
 *   score (0-1 or 0-100), reasons (text[]), culture_pass_eligible (bool, optional)
 *
 * Until that function exists (or in demo mode) a basic client-side ranking is used. It only reads the
 * student's own profile, which RLS already limits to them.
 *
 * getFeed(profile) -> Promise<{ rows: [{ event, score, reasons, culturePass }], source: "server" | "fallback" | "demo" }>
 */
export const FEED_LIMIT = 20;
const MISSING_FN = new Set(["PGRST202", "42883"]); // PostgREST / Postgres: function not found

export async function getFeed(profile, { limit = FEED_LIMIT } = {}) {
  if (demoMode) return { rows: await mockFeed(profile, await listEvents()), source: "demo" };

  const { data, error } = await sb.rpc("rank_events", { p_limit: limit });
  if (error) {
    if (!MISSING_FN.has(error.code)) throw error;
    console.warn("rank_events is not in the database yet; using the basic client-side ranking.");
    return { rows: (await mockFeed(profile, await listEvents())).slice(0, limit), source: "fallback" };
  }
  return { rows: (data || []).map(fromServer), source: "server" };
}

const pct = (n) => Math.round(Math.max(0, Math.min(100, n <= 1 ? n * 100 : n)));

function fromServer(r) {
  const base = r.event || r;
  const reasons = Array.isArray(r.reasons) ? r.reasons : r.reasons ? [String(r.reasons)] : [];
  return {
    event: toEvent({ ...base, id: base.id ?? r.event_id }),
    score: pct(Number(r.score ?? 0) || 0),
    reasons: reasons.map(String).slice(0, 2),
    culturePass: !!(r.culture_pass_eligible ?? base.culture_pass_eligible),
  };
}

// ---------- basic client-side ranking (demo and fallback only) ----------
const GOAL_TEXT = { social: "making friends", unwind: "unwinding", learning: "learning something", fun: "having fun" };
const SIZE_TEXT = { small: "A small group, as you like it", medium: "A mid-sized group, as you like it", large: "A big crowd, as you like it" };

const tagsFor = (interest) => [interest];

async function mockFeed(profile, events) {
  const quiz = await getQuiz();
  const labelOf = (id) => (quiz.interests.find((i) => i.id === id) || { label: id }).label;
  const interests = profile.interests || [];
  const goals = profile.goals || [];
  const max = profile.max_price;

  const rows = [];
  for (const ev of events) {
    if (max != null && ev.price > max) continue; // over budget: hidden (free always passes)

    const hit = interests.find((i) => tagsFor(i).some((t) => ev.tags.includes(t)));
    const overlap = interests.filter((i) => tagsFor(i).some((t) => ev.tags.includes(t))).length;
    const sizeOk = ev.size && ev.size === profile.pref_size;
    const goalHit = goals.find((g) => ev.purposes.includes(g));

    const raw = 0.5 * Math.min(overlap, 2) / 2 + 0.2 * (sizeOk ? 1 : 0) + 0.2 * (goalHit ? 1 : 0) + 0.1;
    const reasons = [];
    if (hit) reasons.push(`You're into ${labelOf(hit)}`);
    if (sizeOk) reasons.push(SIZE_TEXT[ev.size]);
    if (goalHit) reasons.push(`Good for ${GOAL_TEXT[goalHit] || goalHit}`);
    reasons.push(ev.price === 0 ? "Free to join" : "Within your budget");
    reasons.push("Happening soon");

    rows.push({ event: ev, score: Math.round(35 + 63 * raw), reasons: reasons.slice(0, 2), culturePass: !!ev.culturePass });
  }
  return rows.sort((a, b) => b.score - a.score || Date.parse(a.event.start) - Date.parse(b.event.start));
}
