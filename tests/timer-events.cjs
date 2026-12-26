const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("../scripts/load-domain.cjs");
const { runningTime, releaseAction, inspectionPenalty } = load("timer/engine");
const { eventOf, usesInspection, successfulSolves, trainer, events } =
  load("events");
const { activateSession, orderSessions } = load("sessions");
const icons = require("../generated/eventIcons.json");

test("tap starts inspection, an early release keeps inspecting and a ready release starts the solve", () => {
  assert.equal(releaseAction("holding", true, false), "inspect");
  assert.equal(releaseAction("holding", true, true), "cancel");
  assert.equal(releaseAction("ready", true, true), "start");
  assert.equal(releaseAction("holding", false, false), "cancel");
  assert.equal(releaseAction("ready", false, false), "start");
  assert.equal(releaseAction("result", true, false), "ignore");
  assert.deepEqual([14999, 15000, 16999, 17000].map(inspectionPenalty), [
    "none",
    "+2",
    "+2",
    "DNF",
  ]);
});
test("display precision truncates across minutes without changing saved time", () => {
  assert.equal(runningTime(59999, "seconds"), "59");
  assert.equal(runningTime(61999, "seconds"), "1:01");
  assert.equal(runningTime(61999, "tenths"), "1:01.9");
  assert.equal(runningTime(61999, "hidden"), "•••");
  assert.equal(runningTime(61999, undefined), "1:01.99");
});
test("practice events include legacy sessions and custom sessions, and never start inspection", () => {
  assert.equal(eventOf({ id: "oll-practice", event: "333" }), "oll");
  assert.equal(trainer(eventOf({ id: "mine", event: "pll" })), "PLL");
  assert.equal(trainer(eventOf({ id: "zbll-practice", event: "333" })), "ZBLL");
  assert.equal(trainer(eventOf({ id: "custom", event: "zbll" })), "ZBLL");
  assert.equal(eventOf({ id: "old" }), "333");
  for (const event of Object.keys(events)) {
    if (!trainer(event)) assert.ok(icons[event]?.path?.length > 20, event);
    assert.equal(
      usesInspection(event),
      ![
        "oll",
        "pll",
        "zbll",
        "333fm",
        "333bf",
        "444bf",
        "555bf",
        "333mbf",
      ].includes(event),
    );
  }
});
test("review count includes successful full puzzles and excludes DNFs, trainers and moved attempts", () => {
  const solved = { id: "s", penalty: "none" };
  assert.equal(
    successfulSolves({
      attempts: [{ id: "moved" }],
      sessions: [
        { id: "oll-practice", solves: [solved] },
        { id: "custom", event: "pll", solves: [solved] },
        { id: "zbll-practice", solves: [solved] },
        {
          id: "regular",
          event: "222",
          solves: [
            solved,
            { id: "moved" },
            { id: "x", penalty: "DNF" },
            { id: "p", penalty: "+2" },
          ],
        },
      ],
    }),
    2,
  );
});
test("switching sessions retains recency and tolerates deleted or duplicate ids", () => {
  let store = {
    sessions: ["a", "b", "c", "d"].map((id) => ({ id })),
    activeSessionId: "a",
  };
  for (const id of ["c", "b", "d", "b"]) store = activateSession(store, id);
  assert.deepEqual(
    store.sessions.map((s) => s.id),
    ["b", "d", "c", "a"],
  );
  assert.deepEqual(
    orderSessions(store.sessions, "c", ["gone", "d", "d", "a"]).map(
      (s) => s.id,
    ),
    ["c", "d", "a", "b"],
  );
});

test("scramble distance checks reject short solutions even after cancellations and rotations", async () => {
  const { allowedState } = await import("../scripts/scramble-filter.mjs");
  for (const [event, short, valid] of [
    ["222", "x y R U B F F'", "L2 F' U R2 F' U2 L' F' U2 L' U'"],
    ["pyram", "L U B R' u b b'", "R B L U' B' R B' R U b' u'"],
    ["skewb", "B U L' R U B U U'", "U L U R' L R U R L U' L"],
    [
      "sq1",
      "(1, 0) / (-1, 2) /",
      "(-5, 0) / (3, 0) / (-1, 2) / (0, 3) / (3, 0) / (1, -2) / (-1, -3) / (3, 3) / (-1, 0) / (2, 0) / (2, 0) / (-4, 0) / (0, 3) /",
    ],
  ]) {
    assert.equal(await allowedState(event, short), false, event);
    assert.equal(await allowedState(event, valid), true, event);
  }
  assert.equal(await allowedState("sq1", "(-1, 0) / (1, 0)"), false);
});
test("large puzzle and Clock checks compare actual states including rotated and cancelled turns", async () => {
  const { allowedState } = await import("../scripts/scramble-filter.mjs");
  for (const event of ["444", "555", "666", "777", "minx", "clock"]) {
    const short =
      event === "clock"
        ? "ALL2+ y2"
        : event === "minx"
          ? "R++ R-- U"
          : "R U U' Rw Rw'";
    const longer =
      event === "clock"
        ? "ALL2+ y2 U3+"
        : event === "minx"
          ? "R++ D-- U"
          : "R U Rw";
    assert.equal(await allowedState(event, short), false, event);
    assert.equal(await allowedState(event, longer), true, event);
  }
});
