// One Supabase client for the whole app. Uses only the public anon key.
const cfg = window.APP_CONFIG || {};

export const demoMode = !(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);

export const sb = demoMode
  ? null
  : window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
