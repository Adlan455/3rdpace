// One Supabase client for the whole app. Uses only the public anon key.
const cfg = window.APP_CONFIG || {};

export const demoMode = !(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);

export const sb = demoMode
  ? null
  : window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

export function raise(error) {
    if (!error) return;
    console.error("[db]", error.code, error.message);   // for you, in the console

    const message =
        error.code === "42501" ? "You don't have access to that." :
            error.code === "23505" ? "That's already saved." :
                error.code === "23503" ? "That record no longer exists." :
                    "Something went wrong. Try again.";

    const e = new Error(message);
    e.code = error.code;
    throw e;
}