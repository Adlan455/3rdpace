/**
 * Ice-breaker line for an event, keyed by the canonical tag vocabulary.
 * Add a line here when a tag is added to quiz.json, or that event falls
 * back to the generic question.
 * Interface: getIcebreaker(event) -> Promise<string>
 */
const BY_TAG = {
    art: "What's the last thing you made or saw that you really liked?",
    photography: "What's a photo you took recently that you still like?",
    music: "What's the one song you'd play to get this room going?",
    film: "What's a film you'd happily rewatch tonight?",
    crafts: "What's the last thing you made with your hands?",
    writing: "What's something you read lately that stuck with you?",
    sports: "What sport did you try recently that surprised you?",
    fitness: "What's the workout you actually look forward to?",
    outdoors: "What's your favourite spot in Singapore to get some air?",
    dance: "What song gets you moving before you decide to?",
    gaming: "What game could you play on repeat and never get bored?",
    boardgames: "What's a board game you'd teach a stranger tonight?",
    food: "What's the dish you'd happily queue for?",
    culture: "What's a place in Singapore you'd show a visitor first?",
    languages: "What's a phrase from another language you wish English had?",
    tech: "What small thing have you built or fixed lately?",
    talks: "What's something you learned recently that you'd tell a friend about?",
    volunteering: "What made you want to show up for this one?",
    sustainability: "What's one small change you've made that actually stuck?",
    wellness: "What's your go-to way to slow down?",
};
const FALLBACK = "What made you want to come to this one?";

export async function getIcebreaker(event) {
    const tag = (event.tags || []).find((t) => BY_TAG[t]);
    return tag ? BY_TAG[tag] : FALLBACK;
}