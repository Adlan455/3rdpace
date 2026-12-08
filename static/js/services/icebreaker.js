/**
 * Ice-breaker line for an event. MOCK until Nabil ships his generator.
 * Interface to keep: getIcebreaker(event) -> Promise<string>
 */
const BY_TAG = {
  arts: "What's the last thing you made or saw that you really liked?",
  music: "What's the one song you'd play to get this room going?",
  outdoors: "What's your favourite spot in Singapore to get some air?",
  sports: "What sport did you try recently that surprised you?",
  food: "What's the dish you'd happily queue for?",
  tech: "What small thing have you built or fixed lately?",
  career: "What's something you learned recently that you'd tell a friend about?",
  volunteering: "What made you want to show up for this one?",
  wellness: "What's your go-to way to slow down?",
  games: "What game could you play on repeat and never get bored?",
};
const FALLBACK = "What made you want to come to this one?";

export async function getIcebreaker(event) {
  const tag = (event.tags || []).find((t) => BY_TAG[t]);
  return tag ? BY_TAG[tag] : FALLBACK;
}
