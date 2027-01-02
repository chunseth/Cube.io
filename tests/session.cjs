const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  selectSolves,
  moveSolve,
  removeSolve,
  solveTime,
  solveTitle,
  solveText,
} = require("../scripts/load-domain.cjs")("solveList");
const {
  sessionNameSuggestion,
  SESSION_NAME_LIMIT,
  deleteSession,
  renameSession,
} = require("../scripts/load-domain.cjs")("sessions");

test("renaming selects the renamed session and keeps its solves", () => {
  const sessions = [
    { id: "a", name: "First", solves: [] },
    { id: "b", name: "Second", solves: [{ id: "s" }] },
  ];
  const next = renameSession({ sessions, activeSessionId: "a" }, "b", "Finals");
  assert.equal(next.activeSessionId, "b");
  assert.deepEqual(next.sessions, [
    { ...sessions[1], name: "Finals" },
    sessions[0],
  ]);
  assert.equal(sessions[1].name, "Second");
});

test("deleting a session keeps the selection unless the active session was removed", () => {
  const sessions = [{ id: "a" }, { id: "b" }, { id: "main" }];
  const store = { sessions, activeSessionId: "a" };
  const next = deleteSession(store, "b");
  assert.equal(next.activeSessionId, "a");
  assert.deepEqual(next.sessions, [sessions[0], sessions[2]]);
  assert.equal(deleteSession(store, "a").activeSessionId, "b");
  assert.equal(deleteSession(next, "a").activeSessionId, "main");
});

test("duplicate session names get the first available suffix across all events", () => {
  const sessions = [
    { id: "main", name: "Default Session", event: "333" },
    { id: "a", name: "3×3", event: "333" },
    { id: "b", name: "3×3 2", event: "222" },
  ];
  assert.equal(sessionNameSuggestion(sessions, "3×3"), "3×3 3");
  assert.equal(sessionNameSuggestion(sessions, "3×3 3"), undefined);
  assert.equal(
    sessionNameSuggestion(sessions, "  default   SESSION  "),
    "default   SESSION 2",
  );
});

test("renaming excludes only the edited session from name checks", () => {
  const sessions = [
    { id: "a", name: "Practice" },
    { id: "b", name: "Finals" },
  ];
  assert.equal(sessionNameSuggestion(sessions, "practice", "a"), undefined);
  assert.equal(sessionNameSuggestion(sessions, "Finals", "a"), "Finals 2");
  assert.equal(sessionNameSuggestion(sessions, "Finals 2", "a"), undefined);
});

test("numbered suggestions fit the input without cutting an emoji in half", () => {
  const prefix = "x".repeat(SESSION_NAME_LIMIT - 3);
  const name = prefix + "🎲!";
  assert.equal(sessionNameSuggestion([{ id: "a", name }], name), prefix + " 2");
});

const solve = (id, timeMs, createdAt, penalty = "none", comment = "") => ({
  id,
  timeMs,
  createdAt,
  penalty,
  comment,
  scramble: "R U R'",
  source: "timer",
});
const a = solve("a", 10000, 1, "+2", "Good cross");
const b = solve("b", 11000, 3);
const c = solve("c", 9000, 2, "DNF");
test("copying a solve keeps the penalty, event, scramble, session and comment", () => {
  const text = solveText(a, { id: "main", name: "Practice", event: "333" });
  const date = new Date(a.createdAt).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
  assert.equal(
    text,
    `12.00 (10.00 +2)\n3×3 · ${date}\nScramble:\nR U R'\nSession: Practice\nComment: Good cross`,
  );
});

test("full solve copies include every Multi-Blind scramble or the written Fewest Moves solution", () => {
  const multi = {
    ...b,
    details: { event: "333mbf", scrambles: [b.scramble, "U2 F'"] },
    score: { event: "333mbf", solved: 2, attempted: 2 },
  };
  const fmc = {
    ...b,
    details: { event: "333fm", solution: "R U' R'" },
  };
  assert.ok(
    solveText(multi, { event: "333mbf", name: "Blind" }).endsWith(
      "2/2 · 2 pts\nScrambles:\n1. R U R'\n2. U2 F'\nSession: Blind",
    ),
  );
  assert.ok(
    solveText(fmc, { event: "333fm", name: "Practice" }).endsWith(
      "Scramble:\nR U R'\nSolution: R U' R'\nSession: Practice",
    ),
  );
});

const options = {
  query: "",
  sort: "date",
  direction: "descending",
  hasPenalty: false,
  hasComment: false,
};
test("session defaults to newest first and supports date ascending", () => {
  assert.deepEqual(
    selectSolves([a, b, c], options).map((s) => s.id),
    ["b", "c", "a"],
  );
  assert.deepEqual(
    selectSolves([a, b, c], { ...options, direction: "ascending" }).map(
      (s) => s.id,
    ),
    ["a", "c", "b"],
  );
});
test("solve-time sorting includes penalties and DNF in both directions", () => {
  assert.deepEqual(
    selectSolves([a, b, c], {
      ...options,
      sort: "time",
      direction: "ascending",
    }).map((s) => s.id),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    selectSolves([a, b, c], { ...options, sort: "time" }).map((s) => s.id),
    ["c", "a", "b"],
  );
});
test("penalties mark the raw time and explain the adjusted result in details", () => {
  assert.equal(solveTime(a), "10.00+");
  assert.equal(solveTitle(a), "12.00 (10.00 +2)");
  const minute = { ...a, timeMs: 59999 };
  assert.equal(solveTime(minute), "59.99+");
  assert.equal(solveTitle(minute), "1:01.99 (59.99 +2)");
  for (const query of ["59.99+", "1:01.99", "+2"]) {
    assert.deepEqual(selectSolves([minute, b], { ...options, query }), [
      minute,
    ]);
  }
  assert.equal(solveTime({ ...a, penalty: "DNF" }), "DNF");
  assert.equal(solveTime({ ...a, penalty: "none" }), "10.00");
  assert.equal(solveTitle({ ...a, penalty: "DNF" }), "DNF");
  assert.equal(solveTitle({ ...a, penalty: "none" }), "10.00");
});
test("search and independent penalty/comment filters combine", () => {
  assert.deepEqual(
    selectSolves([a, b, c], { ...options, hasPenalty: true }).map((s) => s.id),
    ["c", "a"],
  );
  assert.deepEqual(
    selectSolves([a, b, c], {
      ...options,
      hasComment: true,
      hasPenalty: true,
      query: "CROSS",
    }).map((s) => s.id),
    ["a"],
  );
  assert.equal(
    selectSolves([a, b, c], { ...options, query: "unmatched" }).length,
    0,
  );
  assert.equal(
    selectSolves([solve("blank", 1, 1, "none", "   ")], {
      ...options,
      hasComment: true,
    }).length,
    0,
  );
});
test("moving preserves solve fields and chronological order without duplication", () => {
  const store = {
    sessions: [
      { id: "source", solves: [a] },
      { id: "target", solves: [b, c] },
    ],
  };
  const moved = moveSolve(store, "a", "target");
  assert.equal(moved.sessions[0].solves.length, 0);
  assert.deepEqual(moved.sessions[1].solves, [b, c, a]);
  assert.equal(moved.sessions[1].solves[2].comment, "Good cross");
  assert.equal(store.sessions[0].solves.length, 1);
  assert.equal(moveSolve(store, "a", "missing"), store);
  assert.equal(moveSolve(store, "a", "source"), store);
});

test("deleting a solve removes only that time and its linked attempt", () => {
  const other = { id: "other", solves: [c] };
  const store = {
    sessions: [{ id: "practice", solves: [a, b] }, other],
    attempts: [a, c],
  };
  const next = removeSolve(store, a.id);
  assert.deepEqual(next.sessions[0].solves, [b]);
  assert.deepEqual(next.attempts, [c]);
  assert.equal(next.sessions[1], other);
  assert.deepEqual(store.sessions[0].solves, [a, b]);
});
