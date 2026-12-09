import { sb, demoMode } from "./supabase.js";

/**
 * Report and block. Real tables (confirmed by read probes, inserts untested):
 *   reports(id, reporter_id, reported_user_id, message_id, reason, status, created_at)
 *   blocks(blocker_id, blocked_id, created_at)
 * Blocking hides that person's name and messages for you in this browser UI only.
 */
export const REASONS = ["Spam", "Harassment", "Inappropriate content", "Other"];
const DEMO_BLOCKS = "3rdpace_demo_blocks";
const DEMO_REPORTS = "3rdpace_demo_reports";
const readDemo = (k) => JSON.parse(localStorage.getItem(k) || "[]");

export async function listBlocked(userId) {
  if (demoMode) return new Set(readDemo(DEMO_BLOCKS));
  const { data, error } = await sb.from("blocks").select("blocked_id").eq("blocker_id", userId);
  if (error) throw error;
  return new Set(data.map((r) => r.blocked_id));
}

export async function blockUser(userId, targetId) {
  if (demoMode) return localStorage.setItem(DEMO_BLOCKS, JSON.stringify([...new Set([...readDemo(DEMO_BLOCKS), targetId])]));
  const { error } = await sb.from("blocks").insert({ blocker_id: userId, blocked_id: targetId });
  if (error && error.code !== "23505") throw error; // already blocked
}

export async function unblockUser(userId, targetId) {
  if (demoMode) return localStorage.setItem(DEMO_BLOCKS, JSON.stringify(readDemo(DEMO_BLOCKS).filter((x) => x !== targetId)));
  const { error } = await sb.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", targetId);
  if (error) throw error;
}

export async function reportUser(userId, targetId, reason, messageId = null) {
  if (demoMode) return localStorage.setItem(DEMO_REPORTS, JSON.stringify([...readDemo(DEMO_REPORTS), { targetId, messageId, reason }]));
  const row = { reporter_id: userId, reported_user_id: targetId, reason };
  if (messageId != null) row.message_id = messageId;
  const { error } = await sb.from("reports").insert(row);
  if (error) throw error;
}

/**
 * Report a message. The database function files the report AND hides the
 * message in one atomic call (schema/005_consolidate.sql), so the case
 * disappears for everyone without a moderation queue.
 */
export async function reportMessage(messageId, reason = "reported") {
    if (demoMode) return localStorage.setItem(DEMO_REPORTS, JSON.stringify([...readDemo(DEMO_REPORTS), { messageId, reason }]));
    const { error } = await sb.rpc("report_message", { p_message_id: messageId, p_reason: reason });
    if (error) throw error;
}