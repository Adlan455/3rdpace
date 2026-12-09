import { el, show } from "./dom.js";
import { getEvent } from "./services/events.js";
import { listGoing, join, leave } from "./services/attendance.js";
import { listMessages, sendMessage, subscribe, isChatOpen, MAX_LEN } from "./services/chat.js";
import { getIcebreaker } from "./services/icebreaker.js";
import { getFeed } from "./services/ranking.js";
import { fmtDate, fmtDay, fmtTime, fmtPrice } from "./format.js";
import { tagLabel } from "./services/quiz.js";
import { listBlocked } from "./services/safety.js";
import { moreMenu } from "./safetyUi.js";
<<<<<<< HEAD
import { getProfileById } from "./services/profile.js";

=======
import { creditFor } from "./services/photoCredits.js";
>>>>>>> 4f6979930499c0e06a25194f42dbdff71afda400

let stopChat = null;
/** Called by the router whenever the page changes, so the chat connection is always closed. */
export function leaveEventPage() { if (stopChat) { stopChat(); stopChat = null; } }

const PASTELS = ["green", "peach", "lavender", "yellow", "blue"];
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; } };
const initial = (name) => (name || "?").trim()[0].toUpperCase();

function ring(pct) {
  return el("span", { class: "ring big", style: `--p:${pct}`, title: pct + "% match" }, el("b", {}, pct + "%"));
}

export async function eventView(user, profile, id) {
  leaveEventPage();
  const back = el("a", { class: "back", href: "#/feed" }, "Back to your feed");
  show(back, el("div", { class: "skeleton tall" }));

  let ev, going, ice, rank;
  try {
    [ev, going] = await Promise.all([getEvent(id), listGoing(id)]);
    [ice, rank] = await Promise.all([getIcebreaker(ev), getFeed(profile).then(({ rows }) => rows.find((r) => r.event.id === ev.id) || null)]);
  } catch (ex) {
    return show(back, el("p", { class: "state error" }, "Could not load this event. " + (ex.message || "")),
      el("div", { class: "center" }, el("button", { onclick: () => eventView(user, profile, id) }, "Retry")));
  }

  let blocked = new Set();
  try { blocked = await listBlocked(user.id); } catch { /* no block list: show everyone */ }
  const onBlocked = (uid) => () => { blocked.add(uid); drawGoing(); drawChat(); };

  const amGoing = () => going.some((p) => p.id === user.id);
  const nameOf = (uid) => (uid === user.id ? "You" : (going.find((p) => p.id === uid) || {}).name || "Someone");

  const rsvpSlot = el("div", { class: "side-card" });
  const goingSlot = el("section", { class: "going" });
  const chatSlot = el("div", { class: "side-card chat" });

  // ----- RSVP -----
  function drawRsvp() {
    const err = el("div", { class: "error", role: "alert" });
    const full = ev.slots === 0 && !amGoing();
    const btn = el("button", { type: "button", class: amGoing() ? "secondary wide" : "terra wide", disabled: full }, full ? "Event full" : amGoing() ? "You're going \u00B7 Cancel" : "I'm going");
    btn.addEventListener("click", async () => {
      err.textContent = "";
      btn.disabled = true;
      try {
        if (amGoing()) await leave(id, user.id); else await join(id, user.id);
        // Re-read both: the database updates slots_left, and others may have joined meanwhile.
        [going, ev] = await Promise.all([listGoing(id), getEvent(id)]);
        drawAll();
      } catch (ex) {
        err.textContent = "Could not update. " + (ex.message || "Try again.");
        btn.disabled = false;
      }
    });
    rsvpSlot.replaceChildren(
      el("h3", {}, amGoing() ? "See you there" : "Want to go?"),
      el("p", { class: "meta" }, ev.slots == null ? "Open to everyone" : ev.slots === 0 ? "No slots left" : `${ev.slots} slot${ev.slots === 1 ? "" : "s"} left`),
      btn, err,
      el("p", { class: "hint" }, amGoing() ? "Say hi in the chat below." : "Going unlocks the event chat."));
  }

  // ----- Who's going -----
  function drawGoing() {
    const named = going.filter((p) => p.name && !blocked.has(p.id));
    goingSlot.replaceChildren(
      el("h2", {}, "Who's going"),
      going.length
        ? el("div", { class: "people" },
          ...named.slice(0, 8).map((p, i) => el("span", { class: "person-wrap" },
            el("a", { class: "person", href: "#/profile/" + encodeURIComponent(p.id) },
              el("i", { class: "av " + PASTELS[i % PASTELS.length] }, initial(p.name)), p.name === "You" ? "You" : p.name.split(/\s+/)[0]),
            p.id === user.id ? null : moreMenu(user.id, p.id, { onBlocked: onBlocked(p.id) }))),
          going.length > named.length ? el("span", { class: "meta" }, `+${going.length - named.length} more`) : null)
        : el("p", { class: "meta" }, "No one yet. Be the first."),
      el("p", { class: "hint" }, `${going.length} going. Only first names are shown.`));
  }

  // ----- Chat -----
  function drawChat() {
    if (stopChat) { stopChat(); stopChat = null; }
    const bubble = el("div", { class: "ice" }, el("strong", {}, "Ice-breaker"), el("p", {}, "\u201C" + ice + "\u201D"));
    if (!amGoing()) {
      return chatSlot.replaceChildren(bubble,
        el("p", { class: "state small" }, "Tap \u201CI'm going\u201D to join the chat with the others."));
    }
    const list = el("ul", { class: "msgs", "aria-live": "polite" });
    const status = el("p", { class: "hint" });
    const seen = new Set();
    const nodes = new Map();            // message id -> <li>, so a report can remove it
    const history = { highestId: 0 };
    const add = (m) => {
      if (seen.has(m.id)) return;
      seen.add(m.id);
      history.highestId = Math.max(history.highestId, Number(m.id) || 0);
      if (blocked.has(m.user_id)) return;
      const mine = m.user_id === user.id;
        const when = fmtTime(m.created_at);
        const who = el("span", { class: "who" }, nameOf(m.user_id) + " \u00B7 " + when);
        const li = el("li", { class: "msg" + (mine ? " mine" : "") },
            who,
            el("span", { class: "body" }, m.body),
          mine ? null : moreMenu(user.id, m.user_id, {
              messageId: m.id,
              onBlocked: onBlocked(m.user_id),
              onReported: (id) => { nodes.get(id)?.remove(); nodes.delete(id); seen.delete(id); },
          }));
      nodes.set(m.id, li);
        if (!going.some((p) => p.id === m.user_id)) {
            getProfileById(m.user_id)
                .then((p) => { if (p?.name) who.textContent = p.name + " \u00B7 " + when; })
                .catch(() => {});
        }
        list.append(li);
      list.scrollTop = list.scrollHeight;
    };

    const open = isChatOpen(ev);
    const input = el("input", { type: "text", maxlength: String(MAX_LEN), placeholder: open ? "Say hi\u2026" : "Chat closed", "aria-label": "Message", autocomplete: "off", disabled: !open });
    const send = el("button", { type: "submit", class: "terra", disabled: !open }, "Send");
    const err = el("div", { class: "error", role: "alert" });
    const form = el("form", {
      class: "send",
      onsubmit: async (e) => {
        e.preventDefault();
        const text = input.value;
        if (!text.trim()) return;
        err.textContent = "";
        send.disabled = true;
        try { add(await sendMessage(id, user.id, text)); input.value = ""; }
        catch (ex) { err.textContent = "Message not sent. " + (ex.message || "Try again."); }
        finally { send.disabled = false; input.focus(); }
      },
    }, input, send);

    chatSlot.replaceChildren(bubble, list, form, err, status);
    if (!open) chatSlot.append(el("p", { class: "hint" }, "This chat closed two hours after the event."));
    listMessages(id).then((rows) => rows.forEach(add))
      .catch((ex) => { err.textContent = "Could not load messages. " + (ex.message || ""); });
    stopChat = subscribe(id, add, (mode) => {
      status.textContent = mode === "live" ? "Live" : "Refreshing every few seconds";
    }, history);
  }

  function drawAll() { drawRsvp(); drawGoing(); drawChat(); }

  // ----- Page -----
  const tint = PASTELS[Math.abs([...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0)) % PASTELS.length];
  const website = safeUrl(ev.url);
  const creditSlot = el("p", { class: "photo-credit" });
  creditFor(ev.image).then((c) => {
    if (!c) return creditSlot.remove();
    const src = safeUrl(c.source);
    creditSlot.append("Photo: " + c.artist + ", " + c.license + ", via ",
      src ? el("a", { href: src, target: "_blank", rel: "noopener noreferrer" }, "Wikimedia Commons") : "Wikimedia Commons");
  });
  const endTime = ev.end ? " \u2013 " + fmtTime(ev.end) : "";
  const main = el("div", { class: "event-main" },
    el("div", { class: "event-img " + tint },
      ev.image ? el("img", { src: ev.image, alt: "", onerror: (e) => e.currentTarget.remove() }) : null,
      rank && rank.culturePass ? el("span", { class: "pill cp" }, "Culture Pass") : null),
    creditSlot,
    el("div", { class: "event-title" },
      el("div", {},
        el("p", { class: "meta" }, fmtDay(ev.start) + (ev.organiser ? " \u00B7 " + ev.organiser : "")),
        el("h1", {}, ev.title)),
      rank ? ring(rank.score) : null),
    rank ? el("ul", { class: "reasons big" }, ...rank.reasons.map((r) => el("li", {}, r)))
      : el("p", { class: "meta" }, "Not in your top matches right now."),
    el("dl", { class: "facts" },
      el("div", {}, el("dt", {}, "When"), el("dd", {}, fmtDate(ev.start) + endTime)),
      el("div", {}, el("dt", {}, "Where"), el("dd", {}, ev.venue || "To be confirmed")),
      el("div", {}, el("dt", {}, "Price"), el("dd", {}, fmtPrice(ev.price)))),
    el("section", { class: "about" },
      el("h2", {}, "About"),
      el("p", {}, ev.description || "More details soon."),
      el("div", {}, ...ev.tags.map((t) => el("span", { class: "tag" }, tagLabel(t)))),
      website ? el("p", {}, el("a", { href: website, target: "_blank", rel: "noopener noreferrer" }, "Event website")) : null),
    goingSlot);

  show(back, el("div", { class: "event-layout" }, main, el("aside", { class: "event-side" }, rsvpSlot, chatSlot)));
  drawAll();
}
