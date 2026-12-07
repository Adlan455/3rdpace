// Month calendar. Days are "YYYY-MM-DD" keys in Singapore time so every user sees the same day for an event.
const TZ = "Asia/Singapore";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function dayKey(iso) {
  const d = new Date(iso);
  return isNaN(d) ? null : d.toLocaleDateString("en-CA", { timeZone: TZ });
}
export const todayKey = () => dayKey(new Date());

const pad = (n) => String(n).padStart(2, "0");
export const monthOf = (key) => key.slice(0, 7); // "YYYY-MM"

export function shiftMonth(month, delta) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1);
}

/**
 * Returns a DOM node for one month.
 * { month: "YYYY-MM", selected: key|null, eventDays: Set<key>, onSelect(key), onMonth(month) }
 */
export function buildCalendar({ month, selected, eventDays, onSelect, onMonth }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = todayKey();

  const mk = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const title = first.toLocaleDateString("en-SG", { month: "long", year: "numeric", timeZone: "UTC" });
  const prev = mk("button", "link", "‹");
  prev.type = "button"; prev.setAttribute("aria-label", "Previous month");
  prev.addEventListener("click", () => onMonth(shiftMonth(month, -1)));
  const next = mk("button", "link", "›");
  next.type = "button"; next.setAttribute("aria-label", "Next month");
  next.addEventListener("click", () => onMonth(shiftMonth(month, 1)));
  const head = mk("div", "cal-head");
  head.append(prev, mk("strong", null, title), next);

  const grid = mk("div", "cal-grid");
  WEEKDAYS.forEach((w) => grid.append(mk("span", "cal-wd", w)));
  for (let i = 0; i < offset; i++) grid.append(mk("span"));
  for (let d = 1; d <= days; d++) {
    const key = y + "-" + pad(m) + "-" + pad(d);
    const cls = ["cal-day"];
    if (eventDays.has(key)) cls.push("has-events");
    if (key === today) cls.push("today");
    if (key === selected) cls.push("selected");
    const b = mk("button", cls.join(" "), String(d));
    b.type = "button";
    b.setAttribute("aria-pressed", String(key === selected));
    b.setAttribute("aria-label", key + (eventDays.has(key) ? ", has events" : ""));
    b.addEventListener("click", () => onSelect(key));
    grid.append(b);
  }

  const box = mk("div", "calendar");
  box.append(head, grid);
  return box;
}
