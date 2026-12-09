import { el } from "./dom.js";
import { reportUser, reportMessage, blockUser, REASONS } from "./services/safety.js";

/**
 * A small "..." menu with Report and Block for another person (or one of their messages).
 * onBlocked() runs after a successful block so the page can hide that person.
 */
export function moreMenu(userId, targetId, { messageId = null, onBlocked = () => {}, onReported = () => {} } = {}) {
  const status = el("p", { class: "hint", role: "status" });
  const reason = el("select", { "aria-label": "Reason" }, ...REASONS.map((r) => el("option", { value: r }, r)));
    const run = async (btn, text, fn, done, after = () => {}) => {
        btn.disabled = true; status.textContent = "";
    try { await fn(); after(); status.textContent = done; }
    catch (ex) { status.textContent = text + " failed. " + (ex.message || "Try again."); btn.disabled = false; }
  };
  const send = el("button", { type: "button", class: "small" }, "Send report");
  send.addEventListener("click", () => run(send, "Report", () => (messageId != null ? reportMessage(messageId, reason.value) : reportUser(userId, targetId, reason.value)), "Thanks, we'll look into it.", () => { if (messageId != null) onReported(messageId); }));  const block = el("button", { type: "button", class: "secondary small" }, "Block this person");
  block.addEventListener("click", () => run(block, "Block", async () => { await blockUser(userId, targetId); onBlocked(); }, "Blocked."));
  return el("details", { class: "more" }, el("summary", { "aria-label": "Report or block", title: "Report or block" }, "\u2026"),
    el("div", { class: "more-body" }, el("label", {}, "Report this " + (messageId != null ? "message" : "person")), reason, send, block, status));
}
