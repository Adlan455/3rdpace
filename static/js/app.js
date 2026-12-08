import { demoMode } from "./services/supabase.js";
import { isEduEmail, sendCode, verifyCode, getUser, signOut, NO_ACCOUNT } from "./services/auth.js";
import { listEvents } from "./services/events.js";
import { buildCalendar, dayKey, todayKey, monthOf } from "./calendar.js";
import { el, show } from "./dom.js";
import { getMyProfile } from "./services/profile.js";
import { onboardingView } from "./onboarding.js";
import { UNIS } from "./unis.js";
import { tagLabel, preloadQuiz } from "./services/quiz.js";
import { landingView } from "./landing.js";
import { feedView } from "./feed.js";
import { eventView, leaveEventPage } from "./eventPage.js";
import { profileView } from "./profilePage.js";
import { fmtDate, fmtPrice } from "./format.js";

const nav = document.getElementById("nav");
const banner = document.getElementById("banner");

if (demoMode) {
  banner.hidden = false;
  banner.textContent = "Demo mode: Supabase is not configured. Sample events, and the sign-in code is 123456.";
}

// ---------- views ----------
const uniLogos = () => (window.APP_CONFIG || {}).UNI_LOGOS || {};

function uniTile(u) {
  const src = uniLogos()[u.id];
  const mark = () => el("span", { class: "uni-mark", style: `color:${u.color}` }, u.short);
  const logo = el("span", { class: "uni-logo" },
    src ? el("img", { src, alt: u.name + " logo", loading: "lazy", onerror: (e) => e.currentTarget.replaceWith(mark()) }) : mark());
  return el("li", { class: "uni", style: `--accent:${u.accent}`, title: u.name }, logo, el("span", { class: "uni-name" }, u.name));
}

function unisPanel() {
  return el("aside", { class: "panel unis" },
    el("h3", {}, "For students at Singapore's autonomous universities"),
    el("ul", { class: "uni-grid" }, ...UNIS.map(uniTile)),
    el("p", { class: "hint" }, "Use the email your university gave you."));
}

// Sign up has the university panel. Log in is a single centred card.
const signupLayout = (...left) => show(el("div", { class: "split" }, el("section", {}, ...left), unisPanel()));
const loginLayout = (...kids) => show(el("div", { class: "auth-card" }, ...kids));
const layoutFor = (mode) => (mode === "login" ? loginLayout : signupLayout);

const COPY = {
  signup: { title: "Find events. Meet people.", sub: "Sign up with your school email. We'll send a one-time code.", button: "Send me a code",
    alt: ["Already have an account?", "Log in", "#/login"], create: true },
  login: { title: "Welcome back", sub: "Enter your school email and we'll send you a code.", button: "Send me a code",
    alt: ["New here?", "Sign up", "#/signup"], create: false },
};

function emailView(mode, prefill = "") {
  const c = COPY[mode];
  const input = el("input", { type: "email", id: "email", placeholder: "you@school.edu.sg", autocomplete: "email", required: "" });
  input.value = prefill;
  const err = el("div", { class: "error", role: "alert" });
  const btn = el("button", { type: "submit" }, c.button);
  const form = el("form", {
    onsubmit: async (e) => {
      e.preventDefault();
      err.replaceChildren();
      const email = input.value.trim();
      if (!isEduEmail(email)) { err.textContent = "Please use your school (.edu) email."; return; }
      btn.disabled = true; btn.textContent = "Sending...";
      try { await sendCode(email, { create: c.create }); codeView(email, mode); }
      catch (ex) {
        err.textContent = (ex.message || "Could not send the code. Try again.") + " ";
        if (mode === "login" && ex.message === NO_ACCOUNT) err.append(el("a", { href: "#/signup" }, "Go to Sign up"));
        btn.disabled = false; btn.textContent = c.button;
      }
    },
  }, el("label", { for: "email" }, "School email"), input, btn, err);
  layoutFor(mode)(el("h2", {}, c.title), el("p", { class: "meta" }, c.sub), form,
    el("p", { class: "alt" }, c.alt[0] + " ", el("a", { href: c.alt[2] }, c.alt[1])));
}

function codeView(email, mode) {
  const input = el("input", { inputmode: "numeric", autocomplete: "one-time-code", id: "code", placeholder: "6-digit code", required: "" });
  const err = el("div", { class: "error", role: "alert" });
  const btn = el("button", { type: "submit" }, mode === "login" ? "Log in" : "Verify");
  const form = el("form", {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      btn.disabled = true; btn.textContent = "Checking...";
      try { await verifyCode(email, input.value.trim()); location.hash = "#/feed"; await render(); }
      catch (ex) { err.textContent = ex.message || "Wrong or expired code."; btn.disabled = false; btn.textContent = mode === "login" ? "Log in" : "Verify"; }
    },
  }, el("label", { for: "code" }, "Code sent to " + email), input, btn, err);
  layoutFor(mode)(el("h2", {}, "Check your email"), form,
    el("button", { class: "link", type: "button", onclick: () => emailView(mode, email) }, "Use a different email"));
}

function eventCard(ev) {
  const price = fmtPrice(ev.price);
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
const link = (href, text, current) => el("a", { class: "navlink", href, "aria-current": current ? "page" : null }, text);

let renderId = 0; // render() can run twice at once (first load + hashchange); only the latest may draw

async function render() {
  const me = ++renderId;
  const user = await getUser();
  if (me !== renderId) return;
  const hash = location.hash || "#/";
  nav.replaceChildren();
  leaveEventPage();
  window.scrollTo(0, 0);

  if (!user) {
    nav.append(link("#/login", "Log in", hash === "#/login"), el("a", { class: "btn green small", href: "#/signup" }, "Sign up"));
    if (hash === "#/login") return emailView("login");
    if (hash === "#/signup" || hash === "#/signin") return emailView("signup");
    return landingView();
  }

  show(el("p", { class: "state" }, "Loading..."));
  let profile;
  try {
    profile = await getMyProfile(user.id);
  } catch (ex) {
    if (me !== renderId) return;
    nav.append(el("button", { class: "link", onclick: signOutNow }, "Sign out"));
    return show(el("p", { class: "state error" }, "Could not load your profile. " + (ex.message || "")),
      el("div", { class: "center" }, el("button", { onclick: render }, "Retry")));
  }
  if (me !== renderId) return;
  const initial = ((profile && profile.name) || user.email || "?").trim()[0].toUpperCase();
  const onProfile = hash.startsWith("#/profile");
  nav.append(link("#/feed", "Your feed", hash !== "#/events" && !onProfile), link("#/events", "Calendar", hash === "#/events"), link("#/profile", "Profile", hash === "#/profile"),
    el("button", { class: "link", onclick: signOutNow }, "Sign out"), el("span", { class: "avatar", title: user.email || "" }, initial));

  if (!profile || !profile.onboarded_at) {
    return onboardingView(user, profile, () => { location.hash = "#/feed"; render(); });
  }
  if (onProfile) return profileView(user, profile, hash.length > 10 ? decodeURIComponent(hash.slice(10)) : null);
  if (hash.startsWith("#/event/")) return eventView(user, profile, decodeURIComponent(hash.slice(8)));
  return hash === "#/events" ? eventsView() : feedView(user, profile);
}

async function signOutNow() { await signOut(); location.hash = "#/"; await render(); }

window.addEventListener("hashchange", render);
preloadQuiz().then(render); // tag labels come from quiz.json
