/**
 * Credits for the event photos in static/img/events/ (Wikimedia Commons, free licences).
 * creditFor(imageUrl) -> { artist, license, source } or null for any other image.
 */
const URL_PREFIX = "/static/img/events/";
let loaded = null;

function load() {
  if (!loaded) {
    loaded = fetch(URL_PREFIX + "credits.json")
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}));
  }
  return loaded;
}

export async function creditFor(imageUrl) {
  let path;
  try { path = new URL(String(imageUrl || ""), location.href).pathname; } catch { return null; }
  if (!imageUrl || !path.startsWith(URL_PREFIX)) return null;
  const all = await load();
  return all[path.slice(URL_PREFIX.length)] || null;
}
