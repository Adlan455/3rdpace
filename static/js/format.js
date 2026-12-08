// Date and text helpers shared by views. All times are shown in Singapore time.
const TZ = "Asia/Singapore";

export function fmtDate(iso) {
  if (!iso) return "Date TBC";
  const d = new Date(iso);
  return isNaN(d) ? "Date TBC" : d.toLocaleString("en-SG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
}

/** "Sat 12 Dec" for card pills. */
export function fmtDay(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "TBC" : d.toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
}

export const fmtPrice = (p) => (p > 0 ? "$" + Number(p).toFixed(2) : "Free");

export const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

export function fmtTime(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleTimeString("en-SG", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}
