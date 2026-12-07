/**
 * Quiz definition. MOCK until Syakir ships quiz.json.
 * To swap: replace getQuiz() body with
 *   return (await fetch("/static/quiz.json")).json();
 *
 * Assumed shape (values match rank_prototype.py and the profiles columns):
 * {
 *   interests: [{ id: string, label: string }],          // -> profiles.interests (text[])
 *   questions: [{
 *     id: string,                                         // key in profiles.quiz (raw answers)
 *     field: string,                                      // profiles column this answer writes
 *     text: string,
 *     multi: boolean,                                     // true -> text[] column
 *     options: [{ label: string, value: string|number|null }]
 *   }]
 * }
 */
const MOCK_QUIZ = {
  interests: [
    "photography", "art", "outdoors", "tech", "finance", "startup", "career", "sports",
    "music", "film", "culture", "food", "wellness", "volunteering", "games",
  ].map((id) => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
  questions: [
    { id: "q1", field: "pref_size", multi: false, text: "What size of group feels best?",
      options: [{ label: "Small (under 15)", value: "small" }, { label: "Medium", value: "medium" }, { label: "Large crowd", value: "large" }] },
    { id: "q2", field: "pref_energy", multi: false, text: "What energy level do you enjoy?",
      options: [{ label: "Chill and calm", value: 0 }, { label: "Somewhere in between", value: 0.5 }, { label: "Loud and lively", value: 1 }] },
    { id: "q3", field: "goals", multi: true, text: "What do you want out of events? Pick any.",
      options: [{ label: "Making friends", value: "social" }, { label: "Unwinding", value: "unwind" }, { label: "Learning a skill", value: "learning" }, { label: "Having fun", value: "fun" }] },
    { id: "q4", field: "explore", multi: false, text: "How adventurous should your feed be?",
      options: [{ label: "Stick to what I like", value: 0 }, { label: "A bit of both", value: 0.5 }, { label: "Surprise me", value: 1 }] },
    { id: "q5", field: "free_slots", multi: true, text: "When are you usually free? Pick any.",
      options: [{ label: "Weekday daytime", value: "weekday_day" }, { label: "Weekday evenings", value: "weekday_eve" }, { label: "Weekends", value: "weekend" }] },
    { id: "q6", field: "max_price", multi: false, text: "What's your budget per event?",
      options: [{ label: "Free only", value: 0 }, { label: "Up to $10", value: 10 }, { label: "Up to $20", value: 20 }, { label: "Up to $50", value: 50 }, { label: "No limit", value: null }] },
  ],
};

export async function getQuiz() {
  return MOCK_QUIZ;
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
