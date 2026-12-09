import { el, show } from "./dom.js";
import { getFeed } from "./services/ranking.js";
import { fmtDay, fmtTime, fmtPrice, firstName } from "./format.js";
import { dayKey, todayKey } from "./calendar.js";

const PASTELS = ["green", "peach", "lavender", "yellow", "blue"];
// Date filter. Days are "YYYY-MM-DD" keys in Singapore time, so plain string comparison orders them.
const addDays = (key, n) => new Date(Date.parse(key + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const weekday = (key) => new Date(key + "T00:00:00Z").getUTCDay(); // 0 = Sunday, 6 = Saturday

/** [first, last] day for a "When" option. null means no limit on that side. */
const WHEN = [
  { id: "any", label: "Any date", range: () => [null, null] },
  { id: "today", label: "Today", range: (t) => [t, t] },
  { id: "weekend", label: "This weekend", range: (t) => {
    const dow = weekday(t);
    if (dow === 0) return [t, t]; // Sunday: only today is left
    const sat = dow === 6 ? t : addDays(t, 6 - dow);
    return [sat, addDays(sat, 1)];
  } },
  { id: "next7", label: "Next 7 days", range: (t) => [t, addDays(t, 6)] },
  { id: "next30", label: "Next 30 days", range: (t) => [t, addDays(t, 29)] },
  { id: "range", label: "Pick dates" },
];

const SHOW = [
  { id: "free", label: "Free", test: (r) => r.event.price === 0 },
  { id: "cp", label: "Culture Pass", test: (r) => r.culturePass },
];

function ring(pct) {
  return el("span", { class: "ring", style: `--p:${pct}`, title: pct + "% match" }, el("b", {}, pct + "%"));
}

function feedCard(row, i) {
  const ev = row.event;
  const slots = ev.slots == null ? null : ev.slots + " left";
  const img = ev.image ? el("img", { src: ev.image, alt: "", loading: "lazy", onerror: (e) => e.currentTarget.remove() }) : null;
  return el("a", { class: "ecard", href: "#/event/" + encodeURIComponent(ev.id), "aria-label": ev.title },
    el("div", { class: "ecard-img " + PASTELS[i % PASTELS.length] },
      img,
      el("span", { class: "pill" }, fmtDay(ev.start)),
      row.culturePass ? el("span", { class: "pill cp" }, "Culture Pass") : null),
    el("div", { class: "ecard-body" },
      el("div", { class: "ecard-top" },
        el("div", {}, el("h3", {}, ev.title), el("p", { class: "meta" }, (ev.venue || "Venue TBC") + " · " + fmtTime(ev.start))),
        ring(row.score)),
      el("ul", { class: "reasons" }, ...row.reasons.map((r) => el("li", {}, r))),
      el("div", { class: "ecard-foot" },
        el("span", { class: "price" }, fmtPrice(ev.price)),
        slots ? el("span", { class: "meta" }, slots) : null)));
}

export async function feedView(user, profile) {
  const head = (sub) => el("div", { class: "feed-head" },
    el("h1", {}, `Hi ${firstName(profile.name)}, here's your week`),
    sub ? el("p", { class: "lead" }, sub) : null);

  show(head(), el("div", { class: "grid" }, ...[1, 2, 3, 4, 5, 6].map(() => el("div", { class: "skeleton tall" }))));

  let rows, source;
  try {
    ({ rows, source } = await getFeed(profile));
  } catch (ex) {
    return show(head(), el("p", { class: "state error" }, "Could not load your feed. " + (ex.message || "")),
      el("div", { class: "center" }, el("button", { onclick: () => feedView(user, profile) }, "Retry")));
  }
  if (!rows.length) {
    return show(head(), el("p", { class: "state" }, "No events match your budget yet. Check back soon, or change your answers in your profile."));
  }

  const inRange = (r, [from, to]) => {
    const d = dayKey(r.event.start);
    return !!d && (!from || d >= from) && (!to || d <= to);
  };
  const windowFor = (id) => WHEN.find((w) => w.id === id).range(todayKey());
  let when = rows.some((r) => inRange(r, windowFor("next7"))) ? "next7" : "any";
  const on = new Set(); // "free" / "cp" toggles
  let from = "";
  let to = "";

  const whenChips = el("div", { class: "filters", role: "group", "aria-label": "When" });
  const showChips = el("div", { class: "filters", role: "group", "aria-label": "Show" });
  const rangeBox = el("div", { class: "date-range" });
  const rangeErr = el("p", { class: "error", role: "alert" });
  const fromIn = el("input", { id: "from", type: "date", onchange: (e) => { from = e.target.value; drawList(); } });
  const toIn = el("input", { id: "to", type: "date", onchange: (e) => { to = e.target.value; drawList(); } });
  rangeBox.append(el("label", { for: "from" }, "From"), fromIn, el("label", { for: "to" }, "To"), toIn, rangeErr);
  const grid = el("div", { class: "grid" });
  const count = el("p", { class: "meta" });

  const chip = (label, pressed, onclick) => el("button", { type: "button", class: "fchip", "aria-pressed": String(pressed), onclick }, label);
  const drawChips = () => {
    whenChips.replaceChildren(el("span", { class: "filter-label" }, "When"),
      ...WHEN.map((w) => chip(w.label, w.id === when, () => { when = w.id; drawChips(); drawList(); })));
    showChips.replaceChildren(el("span", { class: "filter-label" }, "Show"),
      ...SHOW.map((f) => chip(f.label, on.has(f.id), () => { on.has(f.id) ? on.delete(f.id) : on.add(f.id); drawChips(); drawList(); })));
    rangeBox.hidden = when !== "range";
  };
  const clear = () => { when = "any"; on.clear(); from = ""; to = ""; fromIn.value = ""; toIn.value = ""; drawChips(); drawList(); };

  const drawList = () => {
    const bad = when === "range" && from && to && to < from;
    rangeErr.textContent = bad ? "End date must be after the start date." : "";
    const span = when === "range" ? (bad ? [null, null] : [from || null, to || null]) : windowFor(when);
    const list = rows.filter((r) => inRange(r, span) && SHOW.every((f) => !on.has(f.id) || f.test(r)));
    count.textContent = `${list.length} event${list.length === 1 ? "" : "s"}, best match first`;
    grid.replaceChildren(...(list.length ? list.map(feedCard) : [
      el("div", { class: "state wide" }, el("p", {}, when === "any" ? "Nothing here. Try another filter." : "Nothing on those dates. Try a wider range."),
        el("button", { type: "button", class: "secondary", onclick: clear }, "Clear filters"))]));
  };
  drawChips();
  drawList();
  show(head("Ranked for you. Each card says why it fits."), whenChips, rangeBox, showChips, count, grid,
    source === "fallback" ? el("p", { class: "hint center" }, "Showing a basic ranking while the full one is being set up.") : null);
}
