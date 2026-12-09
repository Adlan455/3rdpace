import { sb, demoMode } from "./supabase.js";

/**
 * Row shape of public.profiles (Syauqi's schema):
 * { id uuid, name, school, course, dob "YYYY-MM-DD", handles jsonb, gallery text[],
 *   interests text[], quiz jsonb, pref_size text, pref_energy numeric, goals text[],
 *   explore numeric, free_slots text[], max_price numeric|null,
 *   location geography(Point), onboarded_at, created_at, updated_at }
 *
 * Only the signed-in user's own row is read or written here (RLS: id = auth.uid()).
 */
const DEMO_KEY = "3rdpace_demo_profile";

/** Point for a geography column, as EWKT (PostGIS parses this text on insert). */
export const toPoint = (lat, lng) => `SRID=4326;POINT(${Number(lng)} ${Number(lat)})`;

export async function getMyProfile(userId) {
  if (demoMode) return JSON.parse(localStorage.getItem(DEMO_KEY) || "null");
  const { data, error } = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Update own row, or create it if missing. Works whether or not a sign-up trigger already made it.
 *  The first save (About you) must include every NOT NULL column, e.g. name. */
export async function saveMyProfile(userId, patch) {
  if (demoMode) {
    const cur = JSON.parse(localStorage.getItem(DEMO_KEY) || "{}");
    const next = { ...cur, ...patch, id: userId };
    localStorage.setItem(DEMO_KEY, JSON.stringify(next));
    return next;
  }
  // Not an upsert: Postgres checks NOT NULL on the insert half of an upsert, so a partial patch
  // (e.g. only interests) would fail even when the row exists. Update first, insert only if missing.
  const row = { ...patch, updated_at: new Date().toISOString() };
  const upd = await sb.from("profiles").update(row).eq("id", userId).select().maybeSingle();
  if (upd.error) throw upd.error;
  if (upd.data) return upd.data;
  const ins = await sb.from("profiles").insert({ id: userId, ...row }).select().single();
  if (ins.error?.code === "P0001" || /school email/i.test(ins.error?.message ?? "")) throw new Error("Use a Singapore school email to join.");
  if (ins.error) throw ins.error;
  return ins.data;
}

const PUBLIC_COLS = "id,name,school,course,interests,gallery";

/** Another person's profile. Handles are only requested when `withHandles` is true (you share an event).
 *  This is a UI rule. Real privacy needs RLS or a secure view from Syauqi. */
export async function getProfileById(id, withHandles = false) {
  if (demoMode) {
    const people = { d1: "Jun", d2: "Nadia", d3: "Priya" };
    if (!people[id]) return null;
    return { id, name: people[id], school: "SIT", course: "Computing", interests: ["music", "games"], gallery: [],
      handles: withHandles ? { instagram: people[id].toLowerCase() } : undefined };
  }
  const { data, error } = await sb.from("profiles").select(PUBLIC_COLS + (withHandles ? ",handles" : "")).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}
