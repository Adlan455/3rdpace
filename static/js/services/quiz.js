/**
 * Quiz definition, loaded from static/quiz.json (Syakir's file).
 *
 * loadQuiz() fetches it once and returns the shape the UI uses:
 * {
 *   interests: [{ id, label }],                      // flat list -> profiles.interests (text[])
 *   groups: [{ group, options: [{ id, label }] }],   // the same interests, grouped for the picker
 *   pick: { min, max },                              // how many interests to ask for
 *   questions: [{
 *     id: "q1",         // key in profiles.quiz, built from quiz.json's numeric id
 *     field: string,    // profiles column this answer writes
 *     short: string,    // label in the onboarding summary
 *     text: string,
 *     multi: boolean,   // true -> text[] column
 *     max?: number,     // cap for a multi pick (goals: 2), mirrored by the DB
 *     options: [{ label, value }]
 *   }]
 * }
 */
const QUIZ_URL = "/static/quiz.json";

// quiz.json has no budget question. The ranking filters on profiles.max_price, so it is added here.
const BUDGET_QUESTION = {
  id: "q6",
  field: "max_price",
  text: "What's your budget per event?",
  multi: false,
  options: [
    { label: "Free only", value: 0 },
    { label: "Up to $10", value: 10 },
    { label: "Up to $20", value: 20 },
    { label: "Up to $50", value: 50 },
    { label: "No limit", value: null },
  ],
};

// Short labels for the "Your answers so far" panel (not part of quiz.json).
const SHORT = {
  pref_size: "Group size",
  pref_energy: "Energy",
  goals: "Looking for",
  explore: "Feed mix",
  free_slots: "Free time",
  max_price: "Budget",
};

let loaded = null;

function normalise(raw) {
  const groups = raw.interest_groups.map((g) => ({
    group: g.group,
    options: g.options.map((o) => ({ id: o.value, label: o.label })),
  }));
  const questions = raw.questions.map((q) => ({
    id: "q" + q.id,
    field: q.field,
    text: q.text,
    multi: q.type === "multi",
      max: q.max,
    options: q.options,
  }));
  if (!questions.some((q) => q.field === BUDGET_QUESTION.field)) questions.push(BUDGET_QUESTION);
  return {
    interests: groups.flatMap((g) => g.options),
    groups,
    pick: raw.interest_pick,
    questions: questions.map((q) => ({ ...q, short: SHORT[q.field] || q.field })),
  };
}

/** Fetch static/quiz.json once. A failed load is not cached, so the caller can retry. */
export function loadQuiz() {
  if (!loaded) {
    loaded = fetch(QUIZ_URL)
      .then((res) => {
        if (!res.ok) throw new Error("quiz.json returned " + res.status);
        return res.json();
      })
      .then(normalise)
      .catch((ex) => {
        loaded = null;
        throw ex;
      });
  }
  return loaded;
}

/** Display label for an event tag. Works once loadQuiz() has finished; before that it prettifies the id. */
let labels = new Map();
export function tagLabel(tag) {
  return labels.get(tag) || String(tag).replace(/_/g, " ");
}

/** Called by app.js at start so tagLabel() can stay synchronous. A failure only costs prettier labels. */
export async function preloadQuiz() {
  try {
    const quiz = await loadQuiz();
    labels = new Map(quiz.interests.map((i) => [i.id, i.label]));
  } catch (ex) {
    console.warn("Could not load quiz.json:", ex.message);
  }
}

/** Campus / home-area choices for profiles.location. Approximate centre points. */
export const AREAS = [
  { label: "NUS (Kent Ridge)", lat: 1.2966, lng: 103.7764 },
  { label: "NTU (Jurong West)", lat: 1.3483, lng: 103.6831 },
  { label: "SMU (City)", lat: 1.2963, lng: 103.8502 },
  { label: "SIT (Punggol)", lat: 1.4133, lng: 103.9101 },
  { label: "SUTD (Tampines)", lat: 1.3413, lng: 103.9638 },
  { label: "SUSS (Clementi)", lat: 1.3292, lng: 103.7765 },
  { label: "Central", lat: 1.3048, lng: 103.8318 },
  { label: "North", lat: 1.4360, lng: 103.7860 },
  { label: "East", lat: 1.3530, lng: 103.9440 },
  { label: "West", lat: 1.3400, lng: 103.7060 },
];
