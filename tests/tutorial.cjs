const { test } = require("node:test");
const assert = require("node:assert/strict");
const { practiceReducer, targetTab } = require("../scripts/load-domain.cjs")(
  "tutorial",
);

function start() {
  return {
    step: "time",
    store: {
      activeSessionId: "main",
      sessions: ["main", "oll-practice", "pll-practice"].map((id) => ({
        id,
        event: "333",
        solves: [],
      })),
      preferences: { inspection: false },
      cases: [
        { id: "oll-01", type: "OLL" },
        { id: "pll-ua", type: "PLL" },
      ],
      learned: [],
    },
  };
}
const tab = (tab) => ({ type: "tab", tab });
const update = (change) => ({ type: "update", change });
const solve = (source) =>
  update((s) => ({
    ...s,
    sessions: s.sessions.map((session) =>
      session.id === s.activeSessionId
        ? { ...session, solves: [{ source, timeMs: 1243 }] }
        : session,
    ),
  }));
const create = (event) =>
  update((s) => ({
    ...s,
    activeSessionId: "extra",
    sessions: [{ id: "extra", event, solves: [] }, ...s.sessions],
  }));

test("practice requires a timed solve, a visit to Session and a different event", () => {
  const initial = start();
  assert.equal(practiceReducer(initial, tab("Session")), initial);
  assert.equal(practiceReducer(initial, solve("manual")), initial);
  const timed = practiceReducer(initial, solve("timer"));
  assert.equal(targetTab(timed.step), "Session");
  assert.equal(practiceReducer(timed, tab("Train")), timed);
  const review = practiceReducer(timed, tab("Session"));
  assert.equal(practiceReducer(review, tab("Timer")), review);
  const reviewed = practiceReducer(review, { type: "reviewed" });
  const picker = practiceReducer(reviewed, tab("Timer"));
  assert.equal(picker.step, "create");
  for (const event of ["333", "oll", "pll"])
    assert.equal(practiceReducer(picker, create(event)), picker);
  assert.equal(practiceReducer(picker, create("222")).step, "swipe");
  assert.deepEqual(initial, start());
});

test("inspection follows a swipe only when the selected puzzle uses it", () => {
  const picker = { ...start(), step: "create" };
  const swipe = (event) =>
    practiceReducer(practiceReducer(picker, create(event)), { type: "swiped" });
  const inspecting = swipe("pyram");
  assert.equal(inspecting.step, "inspect");
  assert.equal(inspecting.store.preferences.inspection, true);
  assert.equal(practiceReducer(inspecting, solve("timer")).step, "algorithms");
  assert.equal(swipe("333bf").step, "algorithms");
  assert.equal(swipe("333fm").step, "algorithms");
  assert.equal(picker.store.preferences.inspection, false);
});

test("only the corresponding trainer can finish the walkthrough", () => {
  for (const [id, puzzle] of [
    ["oll-01", "OLL"],
    ["pll-ua", "PLL"],
  ]) {
    const cases = practiceReducer(
      { ...start(), step: "algorithms" },
      tab("Algorithms"),
    );
    const learned = practiceReducer(
      cases,
      update((s) => ({ ...s, learned: [id] })),
    );
    const trainers = practiceReducer(learned, tab("Train"));
    assert.equal(
      practiceReducer(trainers, {
        type: "trainer",
        puzzle: puzzle === "OLL" ? "PLL" : "OLL",
      }),
      trainers,
    );
    const trainer = practiceReducer(trainers, { type: "trainer", puzzle });
    assert.deepEqual(practiceReducer(trainer, { type: "back" }), trainers);
    const result = practiceReducer(trainer, { type: "open", puzzle });
    assert.equal(result.step, "done");
    assert.equal(
      result.store.activeSessionId,
      puzzle.toLowerCase() + "-practice",
    );
    assert.deepEqual(cases.store.learned, []);
  }
});
