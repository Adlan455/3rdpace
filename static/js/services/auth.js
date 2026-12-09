import { sb, demoMode } from "./supabase.js";

// Friendly client-side hint only. The real domain allowlist must be enforced by Supabase (Syauqi).
const EDU = /^[^@\s]+@[^@\s]+\.edu(\.[a-z]{2})?$/i;
export const isEduEmail = (e) => EDU.test(e.trim());

// Optional test accounts. Set TEST_ACCOUNT_EMAILS (comma-separated) on the server; they sign in with a fixed code, no email sent.
// In Supabase this is a normal user (Auth > Users) whose password is the code. Leave it unset in production.
const TEST_CODE = "123456";
const testEmails = () => {
    const cfg = window.APP_CONFIG || {};
    const raw = cfg.TEST_ACCOUNT_EMAILS ?? cfg.TEST_ACCOUNT_EMAIL ?? "";
    const list = Array.isArray(raw) ? raw : String(raw).split(",");
    return list.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
};
const isTestAccount = (email) => testEmails().includes(email.trim().toLowerCase());

const DEMO_KEY = "3rdpace_demo_user";
const DEMO_CODE = "123456";

export const NO_ACCOUNT = "No account found for that email. Sign up first.";
const DEMO_ACCOUNTS = "3rdpace_demo_accounts";
const demoAccounts = () => JSON.parse(localStorage.getItem(DEMO_ACCOUNTS) || "[]");

/** create=true is Sign up (makes the account if new). create=false is Log in (existing accounts only). */
export async function sendCode(email, { create = true } = {}) {
  if (isTestAccount(email)) return;
  if (demoMode) {
    if (!create && !demoAccounts().includes(email.trim().toLowerCase())) throw new Error(NO_ACCOUNT);
    return;
  }
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: create } });
  if (error) throw (!create && /signups? not allowed|not found/i.test(error.message)) ? new Error(NO_ACCOUNT) : error;
}

export async function verifyCode(email, token) {
  if (demoMode) {
    if (token !== DEMO_CODE) throw new Error("Wrong code. In demo mode use " + DEMO_CODE + ".");
    localStorage.setItem(DEMO_KEY, JSON.stringify({ id: "demo-user", email }));
    const list = new Set([...demoAccounts(), email.trim().toLowerCase()]);
    localStorage.setItem(DEMO_ACCOUNTS, JSON.stringify([...list]));
    return;
  }
  if (isTestAccount(email)) {
    const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: token });
    if (error) throw new Error(token === TEST_CODE
      ? "Test account sign-in failed (" + error.message + "). In Supabase go to Authentication > Users, create " + email.trim().toLowerCase()
        + " with password " + TEST_CODE + " and tick Auto Confirm User."
      : "Wrong code. For the test account use " + TEST_CODE + ".");
    return;
  }
  const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error) throw error;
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

