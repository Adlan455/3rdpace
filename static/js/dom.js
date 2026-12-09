// Tiny DOM helper. All text goes through append() (text nodes), never innerHTML.
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
}

// Skips null/false so "cond ? node : null" arguments do not render as the text "null".
export const show = (...nodes) => document.getElementById("app").replaceChildren(...nodes.filter((n) => n != null && n !== false));
