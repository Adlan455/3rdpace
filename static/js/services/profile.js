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

/** Create-or-update own row. Works whether or not a sign-up trigger already made it. */
export async function saveMyProfile(userId, patch) {
  if (demoMode) {
    const cur = JSON.parse(localStorage.getItem(DEMO_KEY) || "{}");
    const next = { ...cur, ...patch, id: userId };
    localStorage.setItem(DEMO_KEY, JSON.stringify(next));
    return next;
  }
  const { data, error } = await sb.from("profiles")
    .upsert({ id: userId, ...patch, updated_at: new Date().toISOString() })
    .select().single();
  if (error) throw error;
  return data;
}
