import { el, show } from "./dom.js";

// Static sample cards on the landing page. They are illustrations, not live data.
function ring(pct) {
  return el("span", { class: "ring", style: `--p:${pct}` }, el("b", {}, pct + "%"));
}

function heroVisual() {
  return el("div", { class: "hero-visual", "aria-hidden": "true" },
    el("div", { class: "float-card f1" },
      el("div", { class: "thumb green" }, "Sat"),
      el("div", { class: "grow" }, el("strong", {}, "Photography walk, Punggol Waterway"), el("p", {}, "Sat 12 Dec · Free · 8 going")),
      ring(92)),
    el("div", { class: "float-card f2" },
      el("div", { class: "thumb peach" }, "Sun"),
      el("div", { class: "grow" }, el("strong", {}, "Pottery night, Tiong Bahru"), el("p", {}, "Sun 13 Dec · $18 · 5 going")),
      ring(81)),
    el("div", { class: "float-card f3" },
      el("div", { class: "dots" }, el("i"), el("i"), el("i")),
      el("strong", {}, "Say hi before you go"),
      el("p", {}, "\u201CWhat's the last photo you took that you were proud of?\u201D")));
}

function step(n, title, text) {
  return el("li", { class: "step" }, el("span", { class: "step-n" }, "0" + n), el("h3", {}, title), el("p", {}, text));
}

export function landingView() {
  const how = el("section", { id: "how", class: "how" },
    el("h2", {}, "How it works"),
    el("ol", { class: "steps" },
      step(1, "Tell us your vibe", "Pick what you're into and answer a few quick questions. About a minute."),
      step(2, "See your best matches", "Events are ranked for you, with the two reasons each one fits."),
      step(3, "Meet before you go", "Say yes to an event and chat with the others who are going.")));

  const hero = el("section", { class: "hero" },
    el("div", { class: "hero-copy" },
      el("p", { class: "eyebrow" }, "For students at Singapore's universities"),
      el("h1", {}, "Your third place, beyond lectures and work."),
      el("p", { class: "lead" }, "Find events that suit you and meet people who are going. Sign in with your school email. No spam, no feeds to scroll."),
      el("div", { class: "cta-row" },
        el("a", { class: "btn terra", href: "#/signup" }, "Find your people"),
        el("button", { type: "button", class: "btn outline", onclick: () => how.scrollIntoView({ behavior: "smooth" }) }, "See how it works")),
      el("p", { class: "hint" }, "Free for students. Your school email stays private. Already a member? ", el("a", { href: "#/login" }, "Log in"))),
    heroVisual());

  const clubs = el("section", { class: "clubs" },
    el("div", {}, el("h2", {}, "Run a club or event?"),
      el("p", {}, "Get in front of students who are actually looking for something to do. Tag your event and we'll match it to the right people.")),
    el("a", { class: "btn green", href: "mailto:hello@3rdpace.example" }, "Talk to us"));

  const foot = el("footer", { class: "foot" }, el("span", {}, "\u00A9 3rdPace"), el("span", {}, "Made for Singapore's students"));

  show(el("div", { class: "landing" }, hero, how, clubs, foot));
}
