import { el, show } from "./dom.js";
import { getFeed } from "./services/ranking.js";
import { fmtDay, fmtTime, fmtPrice, firstName } from "./format.js";

const PASTELS = ["green", "peach", "lavender", "yellow", "blue"];
const WEEK_MS = 7 * 24 * 3600 * 1000;

const FILTERS = [
  { id: "week", label: "This week", test: (r) => { const t = Date.parse(r.event.start); return t >= Date.now() - 3600e3 && t <= Date.now() + WEEK_MS; } },
  { id: "all", label: "All upcoming", test: () => true },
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

  let active = FILTERS[0].test && rows.some(FILTERS[0].test) ? "week" : "all";
  const chips = el("div", { class: "filters", role: "group", "aria-label": "Filter events" });
  const grid = el("div", { class: "grid" });
  const count = el("p", { class: "meta" });
  const draw = () => {
    chips.replaceChildren(...FILTERS.map((f) => el("button", {
      type: "button", class: "fchip", "aria-pressed": String(f.id === active),
      onclick: () => { active = f.id; draw(); },
    }, f.label)));
    const f = FILTERS.find((x) => x.id === active);
    const list = rows.filter(f.test);
    count.textContent = `${list.length} event${list.length === 1 ? "" : "s"}, best match first`;
    grid.replaceChildren(...(list.length ? list.map(feedCard)
      : [el("p", { class: "state wide" }, "Nothing here. Try another filter.")]));
  };
  draw();
  show(head("Ranked for you. Each card says why it fits."), chips, count, grid,
    source === "fallback" ? el("p", { class: "hint center" }, "Showing a basic ranking while the full one is being set up.") : null);
}
