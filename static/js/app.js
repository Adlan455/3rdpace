import { demoMode } from "./services/supabase.js";
import { isEduEmail, sendCode, verifyCode, getUser, signOut } from "./services/auth.js";
import { listEvents } from "./services/events.js";

const app = document.getElementById("app");
const nav = document.getElementById("nav");
const banner = document.getElementById("banner");

if (demoMode) {
  banner.hidden = false;
  banner.textContent = "Demo mode: Supabase is not configured. Sample events, and the sign-in code is 123456.";
}

// Build DOM safely: all user/DB text goes through textContent, never innerHTML.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const k of kids) n.append(k);
  return n;
}
const show = (...nodes) => app.replaceChildren(...nodes);

function fmtDate(iso) {
  if (!iso) return "Date TBC";
  const d = new Date(iso);
  return isNaN(d) ? "Date TBC" : d.toLocaleString("en-SG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// ---------- views ----------
function signInView(prefill = "") {
  const input = el("input", { type: "email", id: "email", placeholder: "you@school.edu.sg", autocomplete: "email", required: "" });
  input.value = prefill;
  const err = el("div", { class: "error", role: "alert" });
  const btn = el("button", { type: "submit" }, "Send me a code");
  const form = el("form", {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      const email = input.value.trim();
      if (!isEduEmail(email)) { err.textContent = "Please use your school (.edu) email."; return; }
      btn.disabled = true; btn.textContent = "Sending...";
      try { await sendCode(email); codeView(email); }
      catch (ex) { err.textContent = ex.message || "Could not send the code. Try again."; btn.disabled = false; btn.textContent = "Send me a code"; }
    },
  }, el("label", { for: "email" }, "School email"), input, btn, err);
  show(el("h2", {}, "Find events. Meet people."), el("p", { class: "meta" }, "Sign in with your school email. We'll send a one-time code."), form);
}

function codeView(email) {
  const input = el("input", { inputmode: "numeric", autocomplete: "one-time-code", id: "code", placeholder: "6-digit code", required: "" });
  const err = el("div", { class: "error", role: "alert" });
  const btn = el("button", { type: "submit" }, "Verify");
  const form = el("form", {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      btn.disabled = true; btn.textContent = "Checking...";
      try { await verifyCode(email, input.value.trim()); location.hash = "#/events"; await render(); }
      catch (ex) { err.textContent = ex.message || "Wrong or expired code."; btn.disabled = false; btn.textContent = "Verify"; }
    },
  }, el("label", { for: "code" }, "Code sent to " + email), input, btn, err);
  show(el("h2", {}, "Check your email"), form,
    el("button", { class: "link", type: "button", onclick: () => signInView(email) }, "Use a different email"));
}

function eventCard(ev) {
  const price = ev.price > 0 ? "$" + Number(ev.price).toFixed(2) : "Free";
  const slots = ev.slots == null ? "" : " · " + ev.slots + " slots left";
  const tags = el("div", {}, ...ev.tags.map((t) => el("span", { class: "tag" }, t)));
  return el("article", { class: "card" },
    el("h3", {}, ev.title),
    el("p", { class: "meta" }, fmtDate(ev.start) + (ev.venue ? " · " + ev.venue : "")),
    el("p", { class: "meta" }, price + slots), tags);
}

async function eventsView() {
  show(el("h2", {}, "Events"), ...[1, 2, 3].map(() => el("div", { class: "skeleton" })));
  try {
    const events = await listEvents();
    if (!events.length) return show(el("h2", {}, "Events"), el("p", { class: "state" }, "No events yet. Check back soon."));
    show(el("h2", {}, "Events"), ...events.map(eventCard));
  } catch (ex) {
    show(el("h2", {}, "Events"),
      el("p", { class: "state error" }, "Could not load events. " + (ex.message || "")),
      el("button", { onclick: eventsView }, "Retry"));
  }
}

// ---------- router ----------
async function render() {
  const user = await getUser();
  nav.replaceChildren();
  if (user) {
    nav.append(el("button", { class: "link", onclick: async () => { await signOut(); location.hash = "#/"; await render(); } }, "Sign out"));
    return eventsView();
  }
  signInView();
}

window.addEventListener("hashchange", render);
render();
