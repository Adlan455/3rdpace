import { sb, raise } from "./supabase.js";

export const toPoint = (lat, lng) => `SRID=4326;POINT(${Number(lng)} ${Number(lat)})`;

const PUBLIC_COLS = "id,name,school,course,interests,gallery";

function toProfile(r) {
    return {
        id: r.id,
        name: r.name,
        school: r.school ?? "",
        course: r.course ?? "",
        dob: r.dob ?? null,
        handles: r.handles,
        gallery: r.gallery,
        interests: r.interests,
        prefSize: r.pref_size,
        prefEnergy: r.pref_energy === null ? null : Number(r.pref_energy),
        goals: r.goals,
        explore: r.explore === null ? null : Number(r.explore),
        freeSlots: r.free_slots,
        maxPrice: r.max_price === null ? null : Number(r.max_price),
        isOnboarded: Boolean(r.onboarded_at),
    };
}

const WRITABLE = {
    name: "name", school: "school", course: "course", dob: "dob",
    handles: "handles", gallery: "gallery", interests: "interests",
    prefSize: "pref_size", prefEnergy: "pref_energy", goals: "goals",
    explore: "explore", freeSlots: "free_slots", maxPrice: "max_price",
};

export async function getMyProfile() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const { data, error } = await sb
        .from("profiles").select("*").eq("id", user.id).maybeSingle();
    raise(error);
    return data ? toProfile(data) : null;
}

export async function createMyProfile(user) {
    const name = (user.email ?? "").split("@")[0].replace(/[._-]+/g, " ").trim() || "Student";
    const { data, error } = await sb
        .from("profiles").insert({ id: user.id, name }).select().single();

    if (error?.code === "P0001" || /school email/i.test(error?.message ?? "")) {
        throw new Error("Use a Singapore school email to join.");
    }
    raise(error);
    return toProfile(data);
}

export async function ensureMyProfile(user) {
    const { data, error } = await sb
        .from("profiles").select("*").eq("id", user.id).maybeSingle();
    raise(error);
    return data ? toProfile(data) : createMyProfile(user);
}

export async function updateMyProfile(patch) {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error("Sign in first.");

    const row = Object.fromEntries(
        Object.entries(WRITABLE)
            .filter(([camel]) => camel in patch)          // `in` so null survives
            .map(([camel, column]) => [column, patch[camel]])
    );
    if (!Object.keys(row).length) return getMyProfile();

    const { data, error } = await sb
        .from("profiles").update(row).eq("id", user.id).select().single();
    raise(error);
    return toProfile(data);
}

export async function getProfileById(id, withHandles = false) {
    const { data, error } = await sb
        .from("profiles")
        .select(PUBLIC_COLS + (withHandles ? ",handles" : ""))
        .eq("id", id)
        .maybeSingle();
    raise(error);
    if (!data) return null;
    return {
        id: data.id,
        name: data.name,
        school: data.school ?? "",
        course: data.course ?? "",
        interests: data.interests,
        gallery: data.gallery,
        handles: withHandles ? (data.handles ?? {}) : {},
    };
}

export async function saveMyProfile(userId, patch) {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error("Sign in first.");
    await ensureMyProfile(user);      // creates the row (+ name) if missing
    return updateMyProfile(patch);    // whitelisted partial update
}
