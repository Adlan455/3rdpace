import { el, show } from "./dom.js";
import { getProfileById, saveMyProfile } from "./services/profile.js";
import { eventIdsOf } from "./services/attendance.js";
import { getEventsByIds } from "./services/events.js";
import { fmtDay } from "./format.js";
import { tagLabel } from "./services/quiz.js";
import { moreMenu } from "./safetyUi.js";
import { UNIS } from "./unis.js";

const IG = /^[A-Za-z0-9._]{1,30}$/;
const TG = /^[A-Za-z0-9_]{3,32}$/;
const clean = (v) => String(v || "").trim().replace(/^@/, "");
const httpsUrl = (u) => { try { const x = new URL(String(u).trim()); return x.protocol === "https:" ? x.href : null; } catch { return null; } };

const logoFor = (school) => {
  const u = UNIS.find((x) => x.short === school);
  const src = u && ((window.APP_CONFIG || {}).UNI_LOGOS || {})[u.id];
  return src ? el("img", { class: "school-logo", src, alt: school + " logo", onerror: (e) => e.currentTarget.remove() }) : null;
};

const handleLinks = (h) => {
  const out = [];
  if (h && IG.test(h.instagram || "")) out.push(el("a", { href: "https://instagram.com/" + h.instagram, target: "_blank", rel: "noopener noreferrer" }, "Instagram @" + h.instagram));
  if (h && TG.test(h.telegram || "")) out.push(el("a", { href: "https://t.me/" + h.telegram, target: "_blank", rel: "noopener noreferrer" }, "Telegram @" + h.telegram));
  return out;
};

const galleryEl = (urls) => el("div", { class: "gallery" },
  ...urls.map(httpsUrl).filter(Boolean).map((u) => el("img", { src: u, alt: "", loading: "lazy", onerror: (e) => e.currentTarget.remove() })));

async function pastEvents(userId) {
  const events = await getEventsByIds(await eventIdsOf(userId));
  const now = Date.now();
  return events.filter((e) => (Date.parse(e.end || e.start) || 0) < now).reverse();
}

function pastSection(events) {
  return el("section", { class: "pf-section" }, el("h2", {}, "Past events"),
    events.length
      ? el("ul", { class: "past" }, ...events.map((e) => el("li", {}, el("a", { href: "#/event/" + encodeURIComponent(e.id) }, e.title), el("span", { class: "meta" }, fmtDay(e.start)))))
      : el("p", { class: "meta" }, "No past events yet."));
}

function header(p, mine, onEdit, userId) {
  return el("div", { class: "pf-head" },
    el("span", { class: "pf-av" }, (p.name || "?").trim()[0].toUpperCase()),
    el("div", { class: "grow" }, el("h1", {}, p.name || "Unnamed"),
      el("p", { class: "meta" }, [p.school, p.course].filter(Boolean).join(" \u00B7 ")), logoFor(p.school)),
    mine ? el("button", { class: "secondary small", onclick: onEdit }, "Edit") : moreMenu(userId, p.id, { onBlocked: () => { location.hash = "#/feed"; } }));
}

const interestsSection = (p) => el("section", { class: "pf-section" }, el("h2", {}, "Interests"),
  (p.interests || []).length ? el("div", {}, ...p.interests.map((t) => el("span", { class: "tag" }, tagLabel(t)))) : el("p", { class: "meta" }, "None yet."));

/** Own profile (id = null) or someone else's. */
export async function profileView(user, myProfile, id = null) {
  const back = el("a", { class: "back", href: "#/feed" }, "Back to your feed");
  show(back, el("div", { class: "skeleton tall" }));
  const mine = !id || id === user.id;

  let p, past, sharedHandles = false;
  try {
    if (mine) {
      p = myProfile;
      past = await pastEvents(user.id);
    } else {
      // Handles are requested only when both of you are going to at least one common event.
      const [theirs, mineIds] = await Promise.all([eventIdsOf(id).catch(() => []), eventIdsOf(user.id)]);
      sharedHandles = theirs.some((e) => mineIds.includes(e));
      p = await getProfileById(id, sharedHandles);
      if (!p) return show(back, el("p", { class: "state" }, sharedHandles ? "Profile not found."
        : "You can only see profiles of people going to the same event as you."));
      past = await pastEvents(id).catch(() => []);
    }
  } catch (ex) {
    return show(back, el("p", { class: "state error" }, "Could not load this profile. " + (ex.message || "")),
      el("div", { class: "center" }, el("button", { onclick: () => profileView(user, myProfile, id) }, "Retry")));
  }

  const draw = () => {
    const links = handleLinks(p.handles);
    const gallery = (p.gallery || []).filter(httpsUrl);
    show(back, el("div", { class: "pf" },
      header(p, mine, edit, user.id),
      interestsSection(p),
      el("section", { class: "pf-section" }, el("h2", {}, "Handles"),
        links.length ? el("p", { class: "links" }, ...links)
          : el("p", { class: "meta" }, mine ? "No handles added. Only people going to the same event as you can see them." : sharedHandles ? "No handles shared." : "Handles are visible to people at the same event.")),
      pastSection(past),
      gallery.length ? el("section", { class: "pf-section" }, el("h2", {}, "Gallery"), galleryEl(gallery)) : null));
  };

  function edit() {
    let urls = [...(p.gallery || [])];
    const err = el("div", { class: "error", role: "alert" });
    const name = el("input", { id: "pf-name", maxlength: "60", required: "" }); name.value = p.name || "";
    const course = el("input", { id: "pf-course", maxlength: "80" }); course.value = p.course || "";
    const ig = el("input", { id: "pf-ig", placeholder: "username", maxlength: "31" }); ig.value = (p.handles || {}).instagram || "";
    const tg = el("input", { id: "pf-tg", placeholder: "username", maxlength: "33" }); tg.value = (p.handles || {}).telegram || "";
    const urlIn = el("input", { id: "pf-url", type: "url", placeholder: "https://\u2026 (optional)" });
    const list = el("ul", { class: "gal-edit" });
    const drawList = () => list.replaceChildren(...urls.map((u, i) => el("li", {}, el("img", { src: u, alt: "", onerror: (e) => e.currentTarget.remove() }),
      el("button", { type: "button", class: "link", onclick: () => { urls.splice(i, 1); drawList(); } }, "Remove"))));
    drawList();
    const addUrl = () => {
      const u = httpsUrl(urlIn.value);
      if (!u) { err.textContent = "Enter a full https:// image link."; return false; }
      err.textContent = ""; if (!urls.includes(u) && urls.length < 6) urls.push(u);
      urlIn.value = ""; drawList(); return true;
    };
    const save = el("button", { type: "submit" }, "Save");
    const form = el("form", {
      class: "pf-form",
      onsubmit: async (e) => {
        e.preventDefault(); err.textContent = "";
        const handles = { instagram: clean(ig.value), telegram: clean(tg.value) };
        if (!name.value.trim()) { err.textContent = "Name is required."; return; }
        if (handles.instagram && !IG.test(handles.instagram)) { err.textContent = "Instagram usernames use letters, numbers, dots and underscores."; return; }
        if (handles.telegram && !TG.test(handles.telegram)) { err.textContent = "Telegram usernames are 3\u201332 letters, numbers or underscores."; return; }
        if (urlIn.value.trim() && !addUrl()) return;
        save.disabled = true; save.textContent = "Saving\u2026";
        try {
          const clear = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
          p = { ...p, ...(await saveMyProfile(user.id, { name: name.value.trim(), course: course.value.trim(), handles: clear(handles), gallery: urls })) };
          draw();
        } catch (ex) { err.textContent = "Could not save. " + (ex.message || "Try again."); save.disabled = false; save.textContent = "Save"; }
      },
    },
      el("label", { for: "pf-name" }, "Name"), name,
      el("label", { for: "pf-course" }, "Course"), course,
      el("label", { for: "pf-ig" }, "Instagram (optional)"), ig,
      el("label", { for: "pf-tg" }, "Telegram (optional)"), tg,
      el("p", { class: "hint" }, "Handles are shown only to people going to the same event as you."),
      el("label", { for: "pf-url" }, "Gallery image links (optional, up to 6)"), urlIn,
      el("button", { type: "button", class: "secondary small", onclick: addUrl }, "Add image"), list,
      el("div", { class: "actions" }, el("button", { type: "button", class: "secondary", onclick: draw }, "Cancel"), save), err);
    show(back, el("div", { class: "pf" }, el("h1", {}, "Edit profile"), form));
  }

  draw();
}
