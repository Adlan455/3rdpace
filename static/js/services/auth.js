import { sb, demoMode, raise } from "./supabase.js";

// Friendly client-side hint only. The real domain allowlist must be enforced by Supabase (Syauqi).
const EDU = /^[^@\s]+@[^@\s]+\.edu(\.[a-z]{2})?$/i;
export const isEduEmail = (e) => EDU.test(e.trim());

const DEMO_KEY = "3rdpace_demo_user";
const DEMO_CODE = "123456";

export async function sendCode(email) {
  if (demoMode) return;
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error){raise(error); throw error} ;
}

export async function verifyCode(email, token) {
  if (demoMode) {
    if (token !== DEMO_CODE) throw new Error("Wrong code. In demo mode use " + DEMO_CODE + ".");
    localStorage.setItem(DEMO_KEY, JSON.stringify({ email }));
    return;
  }
  const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error){raise(error); throw error}
}

export async function getUser() {
  if (demoMode) return JSON.parse(localStorage.getItem(DEMO_KEY) || "null");
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}

export async function signOut() {
  if (demoMode) return localStorage.removeItem(DEMO_KEY);
  await sb.auth.signOut();
}

