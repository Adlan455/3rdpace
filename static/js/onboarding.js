import { el, show } from "./dom.js";
import { loadQuiz, AREAS } from "./services/quiz.js";
import { saveMyProfile, toPoint } from "./services/profile.js";

// Side panel copy: why each step is asked.
const WHY = {
  about: "Your name, school and course appear on your profile. Date of birth is for age-based rules like Culture Pass. Your area helps us rank events near you.",
  interests: "We match these against each event's tags. Pick a few you'd actually turn up for.",
  pref_size: "Some people love a crowd, others prefer a small table. We use this to suggest events that feel comfortable.",
  pref_energy: "A quiet pottery class and a gig are both fun, just differently. This tunes the vibe of your feed.",
  goals: "Tell us what you want out of going, and we'll explain why each event fits.",
  explore: "Pick 'Surprise me' to see events outside your usual interests.",
  free_slots: "We push events that fit your week higher up the feed.",
  max_price: "Events above your budget are hidden. Free events always show.",
};
const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });

/**
 * Onboarding: About you -> Interests -> one screen per quiz question.
 * Each step saves its own fields, so a refresh resumes with answers kept.
 * The last step sets onboarded_at, which the router uses to send the user to the feed.
 */
export async function onboardingView(user, profile, onDone) {
  show(el("p", { class: "state" }, "Loading..."));
  let quiz;
  try {
    quiz = await loadQuiz();
  } catch (ex) {
    return show(el("p", { class: "state error" }, "Could not load the quiz. " + (ex.message || "")),
      el("button", { onclick: () => onboardingView(user, profile, onDone) }, "Retry"));
  }

  const p = { ...(profile || {}) };
  const answers = { ...(p.quiz || {}) };
  const total = 2 + quiz.questions.length;
  let step = 0;
  let live = {};          // unsaved picks on the current step, shown in the side panel
  let why = "";
  const side = el("aside", { class: "panel" });

  const labelOf = (q, v) => (q.options.find((o) => o.value === v) || {}).label ?? String(v);
  function refreshSide() {
    const interests = live.interests ?? p.interests ?? [];
    const rows = [["Interests", interests.length
      ? interests.map((id) => (quiz.interests.find((i) => i.id === id) || { label: id }).label).join(", ") : null, step === 1]];
    quiz.questions.forEach((q, i) => {
      const v = Object.prototype.hasOwnProperty.call(live, q.id) ? live[q.id] : answers[q.id];
      const shown = v === undefined || (Array.isArray(v) && !v.length) ? null
        : Array.isArray(v) ? v.map((x) => labelOf(q, x)).join(", ") : labelOf(q, v);
      rows.push([q.short || q.field, shown, step === i + 2]);
    });
    side.replaceChildren(
      el("h3", {}, "Why we ask"), el("p", { class: "why" }, why),
      el("h3", {}, "Your answers so far"),
      el("dl", { class: "summary" }, ...rows.flatMap(([k, v, cur]) => [
        el("dt", { class: cur ? "current" : null }, k),
        el("dd", { class: v ? null : "empty" }, v || "Not answered yet")])),
      el("p", { class: "hint" }, "Takes about a minute."));
  }

  async function save(patch, btn, err) {
    err.textContent = "";
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "Saving...";
    try {
      Object.assign(p, await saveMyProfile(user.id, patch));
      return true;
    } catch (ex) {
      err.textContent = "Could not save. " + (ex.message || "Try again.");
      return false;
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  function frame(title, body, { onNext, nextLabel = "Next", whyText = "" }) {
    live = {};
    why = whyText;
    refreshSide();
    const err = el("div", { class: "error", role: "alert" });
    const next = el("button", { type: "submit" }, nextLabel);
    const back = step > 0
      ? el("button", { type: "button", class: "secondary", onclick: () => { step--; draw(); } }, "Back")
      : null;
    const form = el("form", { class: "onboard",
      onsubmit: async (e) => { e.preventDefault(); if (await onNext(next, err)) { step++; draw(); } } },
      el("p", { class: "meta" }, `Step ${step + 1} of ${total}`),
      el("div", { class: "progress" }, el("span", { style: `width:${((step + 1) / total) * 100}%` })),
      el("h2", {}, title), ...body, err, el("div", { class: "actions" }, back, next));
    // Capture phase: clear the old error before a chip's own handler runs, so the handler can set a new one.
    form.addEventListener("click", (e) => { if (e.target.closest(".chip")) err.textContent = ""; }, true);
    show(el("div", { class: "split" }, form, side));
    form.querySelector("input, button.chip")?.focus();
  }

  function aboutStep() {
    const f = (id, label, attrs = {}) => {
      const input = el("input", { id, name: id, ...attrs });
      input.value = p[id] ?? "";
      return [el("label", { for: id }, label), input];
    };
    const [nameL, name] = f("name", "Name", { required: true, maxlength: 80, autocomplete: "name" });
    const schoolList = ["NUS", "NTU", "SMU", "SIT", "SUTD", "SUSS"];
    if (p.school && !schoolList.includes(p.school)) schoolList.push(p.school);
    const school = el("select", { id: "school", name: "school", required: true },
      el("option", { value: "" }, "Choose one"),
      ...schoolList.map((n) => el("option", { value: n, selected: p.school === n }, n)));
    const schoolL = el("label", { for: "school" }, "School");
    const [courseL, course] = f("course", "Course", { required: true, maxlength: 80 });
    const [dobL, dob] = f("dob", "Date of birth", { type: "date", required: true, min: "1920-01-01", max: todayISO() });
    const area = el("select", { id: "area", required: true },
      el("option", { value: "" }, "Choose one"),
      ...AREAS.map((a, i) => el("option", { value: String(i), selected: p._area === i }, a.label)));

    frame("About you", [nameL, name, schoolL, school, courseL, course, dobL, dob,
      el("p", { class: "hint" }, "Used for age-based rules like Culture Pass."),
      el("label", { for: "area" }, "Campus or home area"), area,
      el("p", { class: "hint" }, "Used to rank events near you.")], {
      whyText: WHY.about,
      onNext: (btn, err) => {
        if (dob.value > todayISO()) { err.textContent = "Date of birth can't be in the future."; return false; }
        const a = AREAS[Number(area.value)];
        p._area = Number(area.value);
        return save({
          name: name.value.trim(), school: school.value.trim(), course: course.value.trim(),
          dob: dob.value, location: toPoint(a.lat, a.lng),
        }, btn, err);
      },
    });
  }

  function interestsStep() {
    const { min, max } = quiz.pick;
    const valid = new Set(quiz.interests.map((i) => i.id));
    const picked = new Set((p.interests || []).filter((id) => valid.has(id))); // drop values from the old list
    const count = el("p", { class: "meta" });
    const update = () => { count.textContent = `${picked.size} picked (choose ${min} to ${max})`; };
    const showError = (msg) => { document.querySelector(".onboard .error").textContent = msg; };
    const chip = (it) => {
      const btn = el("button", {
        type: "button", class: "chip", "aria-pressed": String(picked.has(it.id)),
        onclick: () => {
          if (picked.has(it.id)) picked.delete(it.id);
          else if (picked.size < max) picked.add(it.id);
          else { showError(`You can pick up to ${max}.`); return; }
          btn.setAttribute("aria-pressed", String(picked.has(it.id)));
          update();
          live.interests = [...picked];
          refreshSide();
        },
      }, it.label);
      return btn;
    };
    const groups = quiz.groups.map((g) => el("fieldset", { class: "chip-group" },
      el("legend", {}, g.group), el("div", { class: "chips" }, ...g.options.map(chip))));
    update();
    frame("What are you into?", [count, ...groups], {
      whyText: WHY.interests,
      onNext: (btn, e) => {
        if (picked.size < min) { e.textContent = `Pick at least ${min}.`; return false; }
        return save({ interests: [...picked] }, btn, e);
      },
    });
  }

  function questionStep(q, isLast) {
    const has = Object.prototype.hasOwnProperty.call(answers, q.id);
    const picked = new Set(q.multi ? (answers[q.id] || []) : has ? [answers[q.id]] : []);
    const refresh = () => chips.forEach((c, i) => c.setAttribute("aria-pressed", String(picked.has(q.options[i].value))));
    const chips = q.options.map((o) => el("button", {
      type: "button", class: "chip option",
      onclick: () => {
          if (q.multi && !picked.has(o.value) && q.max && picked.size >= q.max) {
              // profiles.goals is cardinality <= 2; stop the pick here, not at the DB
            const e = document.querySelector(".onboard .error");
            if (e) e.textContent = `Pick up to ${q.max}.`;
                return;
          }
        if (q.multi) picked.has(o.value) ? picked.delete(o.value) : picked.add(o.value);
        else { picked.clear(); picked.add(o.value); }
        refresh();
        live[q.id] = q.multi ? [...picked] : o.value;
        refreshSide();
      },
    }, o.label));
    refresh();
    frame(q.text, [el("div", { class: q.multi ? "chips" : "chips stack", role: q.multi ? "group" : "radiogroup" }, ...chips)], {
      nextLabel: isLast ? "Finish" : "Next",
      whyText: WHY[q.field] || "",
      onNext: async (btn, err) => {
        if (!picked.size) { err.textContent = q.multi ? "Pick at least one." : "Pick one."; return false; }
        const value = q.multi ? [...picked] : [...picked][0];
        answers[q.id] = value;
        const patch = { [q.field]: value, quiz: { ...answers } };
        if (isLast) patch.onboarded_at = new Date().toISOString();
        const ok = await save(patch, btn, err);
        if (ok && isLast) { onDone(p); return false; }
        return ok;
      },
    });
  }

  function draw() {
    if (step === 0) return aboutStep();
    if (step === 1) return interestsStep();
    const qi = step - 2;
    questionStep(quiz.questions[qi], qi === quiz.questions.length - 1);
  }

  // Resume where the user left off.
  if (p.name && p.dob) step = 1;
  if (step === 1 && (p.interests || []).filter((id) => quiz.interests.some((i) => i.id === id)).length >= quiz.pick.min) {
    const firstUnanswered = quiz.questions.findIndex((q) => !Object.prototype.hasOwnProperty.call(answers, q.id));
    step = 2 + (firstUnanswered === -1 ? quiz.questions.length - 1 : firstUnanswered);
  }
  draw();
}
