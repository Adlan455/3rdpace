import { getQuiz } from "./quiz.js";

/**
 * Feed ranking. MOCK until Syakir ships the real ranker (see rank_prototype.py).
 *
 * Interface to keep when swapping in the real one:
 *   getFeed(profile, events) -> Promise<[{ event, score (0-100), reasons: [string, string], culturePass: boolean }]>
 *
 * Interest ids (what users pick) are mapped onto the tag names used by the events table.
 * Syakir and Nabil own the final mapping; this one only keeps the demo meaningful.
 */
const INTEREST_TO_TAGS = {
  photography: ["arts"], music: ["music"], film: ["arts"], crafts: ["arts"], writing: ["arts"],
  sports: ["sports"], fitness: ["sports"], outdoors: ["outdoors"], dance: ["arts", "music"],
  gaming: ["games"], board_games: ["games"], food: ["food"], culture: ["arts"],
  languages: ["career"], tech: ["tech"], talks: ["career", "tech"], volunteering: ["volunteering"],
  sustainability: ["volunteering", "outdoors"], wellness: ["wellness"],
};
const GOAL_TEXT = { social: "making friends", unwind: "unwinding", learning: "learning something", fun: "having fun" };
const SIZE_TEXT = { small: "A small group, as you like it", medium: "A mid-sized group, as you like it", large: "A big crowd, as you like it" };

const tagsFor = (interest) => [interest, ...(INTEREST_TO_TAGS[interest] || [])];

export async function getFeed(profile, events) {
  const quiz = await getQuiz();
  const labelOf = (id) => (quiz.interests.find((i) => i.id === id) || { label: id }).label;
  const interests = profile.interests || [];
  const goals = profile.goals || [];
  const max = profile.max_price;

  const rows = [];
  for (const ev of events) {
    if (max != null && ev.price > max) continue; // over budget: hidden (free always passes)

    const hit = interests.find((i) => tagsFor(i).some((t) => ev.tags.includes(t)));
    const overlap = interests.filter((i) => tagsFor(i).some((t) => ev.tags.includes(t))).length;
    const sizeOk = ev.size && ev.size === profile.pref_size;
    const goalHit = goals.find((g) => ev.purposes.includes(g));

    const raw = 0.5 * Math.min(overlap, 2) / 2 + 0.2 * (sizeOk ? 1 : 0) + 0.2 * (goalHit ? 1 : 0) + 0.1;
    const reasons = [];
    if (hit) reasons.push(`You're into ${labelOf(hit)}`);
    if (sizeOk) reasons.push(SIZE_TEXT[ev.size]);
    if (goalHit) reasons.push(`Good for ${GOAL_TEXT[goalHit] || goalHit}`);
    reasons.push(ev.price === 0 ? "Free to join" : "Within your budget");
    reasons.push("Happening soon");

    rows.push({ event: ev, score: Math.round(35 + 63 * raw), reasons: reasons.slice(0, 2), culturePass: !!ev.culturePass });
  }
  return rows.sort((a, b) => b.score - a.score || Date.parse(a.event.start) - Date.parse(b.event.start));
}
