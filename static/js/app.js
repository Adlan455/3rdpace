import { demoMode } from "./services/supabase.js";
import { isEduEmail, sendCode, verifyCode, getUser, signOut } from "./services/auth.js";
import { listEvents } from "./services/events.js";
import { buildCalendar, dayKey, todayKey, monthOf } from "./calendar.js";
import { el, show } from "./dom.js";
import { getMyProfile } from "./services/profile.js";
import { onboardingView } from "./onboarding.js";
import { UNIS } from "./unis.js";
import { tagLabel } from "./services/quiz.js";

const nav = document.getElementById("nav");
const banner = document.getElementById("banner");

if (demoMode) {
  banner.hidden = false;
  banner.textContent = "Demo mode: Supabase is not configured. Sample events, and the sign-in code is 123456.";
}

function fmtDate(iso) {
  if (!iso) return "Date TBC";
  const d = new Date(iso);
  return isNaN(d) ? "Date TBC" : d.toLocaleString("en-SG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" });
}

// ---------- views ----------
function uniTile(u) {
  const inner = u.logo
    ? el("img", { src: u.logo, alt: u.name + " logo", loading: "lazy" })
    : el("span", { class: "uni-mark", style: `color:${u.color}` }, u.short);
  return el("li", { class: "uni", style: `--accent:${u.accent}`, title: u.name }, inner, el("span", { class: "uni-name" }, u.name));
}

function unisPanel() {
  return el("aside", { class: "panel unis" },
    el("h3", {}, "For students at Singapore's autonomous universities"),
    el("ul", { class: "uni-grid" }, ...UNIS.map(uniTile)),
    el("p", { class: "hint" }, "Sign in with the email your university gave you."));
}

const authLayout = (...left) => show(el("div", { class: "split" }, el("section", {}, ...left), unisPanel()));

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
  authLayout(el("h2", {}, "Find events. Meet people."), el("p", { class: "meta" }, "Sign in with your school email. We'll send a one-time code."), form);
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
  authLayout(el("h2", {}, "Check your email"), form,
    el("button", { class: "link", type: "button", onclick: () => signInView(email) }, "Use a different email"));
}

function eventCard(ev) {
  const price = ev.price > 0 ? "$" + Number(ev.price).toFixed(2) : "Free";
  const slots = ev.slots == null ? "" : " · " + ev.slots + " slots left";
  const tags = el("div", {}, ...ev.tags.map((t) => el("span", { class: "tag" }, tagLabel(t))));
  return el("article", { class: "card" },
    el("h3", {}, ev.title),
    el("p", { class: "meta" }, fmtDate(ev.start) + (ev.venue ? " · " + ev.venue : "")),
    el("p", { class: "meta" }, price + slots), tags);
}

async function eventsView() {
  const title = el("h2", {}, "Events");
  show(title, ...[1, 2, 3].map(() => el("div", { class: "skeleton" })));
  let events;
  try {
    events = await listEvents();
  } catch (ex) {
    return show(title,
      el("p", { class: "state error" }, "Could not load events. " + (ex.message || "")),
      el("button", { onclick: eventsView }, "Retry"));
  }
  if (!events.length) return show(title, el("p", { class: "state" }, "No events yet. Check back soon."));

  const byDay = new Map();
  for (const ev of events) {
    const k = dayKey(ev.start);
    if (!k) continue;
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(ev);
  }
  const eventCounts = new Map([...byDay].map(([k, list]) => [k, list.length]));

  // Start on the first day with events from today onwards (else today), so the list is not empty on load.
  const today = todayKey();
  let selected = [...eventCounts.keys()].sort().find((k) => k >= today) || today;
  let month = monthOf(selected);

  const calSlot = el("aside", { class: "cal-side" });
  const listSlot = el("section", { class: "event-list" });
  const draw = () => {
    calSlot.replaceChildren(buildCalendar({
      month, selected, eventCounts,
      onSelect: (k) => { selected = k; month = monthOf(k); draw(); },
      onMonth: (m) => { month = m; draw(); },
    }));
    const items = byDay.get(selected) || [];
    const label = new Date(selected + "T00:00:00Z").toLocaleDateString("en-SG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    listSlot.replaceChildren(
      el("h3", { class: "day-title" }, label),
      ...(items.length ? items.map(eventCard) : [el("p", { class: "state" }, "No events on this day. Pick a highlighted day.")]));
  };
  draw();
  show(title, el("div", { class: "events-layout" }, calSlot, listSlot));
}

// ---------- router ----------
async function render() {
  const user = await getUser();
  nav.replaceChildren();
  if (!user) return signInView();

  nav.append(el("button", { class: "link", onclick: async () => { await signOut(); location.hash = "#/"; await render(); } }, "Sign out"));
  show(el("p", { class: "state" }, "Loading..."));
  let profile;
  try {
    profile = await getMyProfile(user.id);
  } catch (ex) {
    return show(el("p", { class: "state error" }, "Could not load your profile. " + (ex.message || "")),
      el("button", { onclick: render }, "Retry"));
  }
  if (!profile || !profile.onboarded_at) {
    return onboardingView(user, profile, () => { location.hash = "#/events"; render(); });
  }
  return eventsView();
}

window.addEventListener("hashchange", render);
render();
