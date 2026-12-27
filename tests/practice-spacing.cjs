const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("../scripts/load-domain.cjs");
const { knownPracticeSetup, identifyCase } = load("content");
const { zbllDeck, zbllSet, identifyZbll } = load("zbllTraining");
const { practiceHistory, nextOll } = load("practice");
const cases = require("../content/cases.json");
const attempt = (caseId, timeMs = 1000) => ({
  caseId,
  timeMs,
  mode: "execution",
  penalty: "none",
});
function history(pool) {
  return pool.flatMap((c, i) =>
    Array(3).fill(attempt(c.id, i === pool.length - 1 ? 10000 : 1000)),
  );
}

test("slow cases get a capped bonus only with consistent execution times", () => {
  const pool = cases.slice(0, 8);
  const attempts = history(pool);
  const slow = pool[7].id;
  assert.equal(practiceHistory(pool, attempts, true).bonus(slow), 0.5);
  assert.equal(practiceHistory(pool, attempts, false).bonus(slow), 0);
  assert.equal(
    practiceHistory(pool, attempts.slice(0, -1), true).bonus(slow),
    0,
  );
  assert.equal(
    practiceHistory(
      pool,
      [attempt(slow), attempt(slow), ...attempts],
      true,
    ).bonus(slow),
    0,
  );
});

for (const type of ["OLL", "PLL"])
  test(
    type + " spaces even the slowest case under repeated identical draws",
    (t) => {
      t.mock.method(Math, "random", () => 0.99999);
      const pool = cases.filter((c) => c.type === type);
      const attempts = history(pool);
      for (let i = 0; i < 15; i++) {
        const moves = knownPracticeSetup(
          cases,
          pool.map((c) => c.id),
          type,
          "",
          attempts,
        );
        const id = identifyCase(moves, type).id;
        if (!i) assert.equal(id, pool.at(-1).id);
        assert.ok(!attempts.slice(0, 5).some((a) => a.caseId === id));
        attempts.unshift(attempt(id));
      }
    },
  );

const minimumGap = [0, 0, 0, 0, 1, 2, 3, 4, 5, 5];

test("only the requested number of recent cases is blocked before any repeats", () => {
  for (const size of [1, 2, 3, 4, 5, 6, 7, 8, 9, 21, 57, 472]) {
    const pool = zbllSet().cases.slice(0, size);
    const order = pool.map((c) => c.id);
    const { blocked } = practiceHistory(pool, [], false, order);
    assert.deepEqual([...blocked], order.slice(0, minimumGap[size] ?? 5));
  }
});

test("ZBLL spaces reviews across rounds and adapts to small sets", (t) => {
  t.mock.method(Math, "random", () => 0);
  for (const size of [1, 2, 4, 6, 12]) {
    const set = { ...zbllSet(), cases: zbllSet().cases.slice(0, size) };
    const attempts = history(set.cases);
    const slow = set.cases.at(-1).id;
    // Draw the slow case first so it is eligible at the round boundary.
    set.cases.reverse();
    const next = zbllDeck(set, true);
    const seen = [];
    for (let i = 0; i < size * 3; i++) {
      const id = identifyZbll(next(attempts)).id;
      assert.ok(
        !attempts.slice(0, minimumGap[size] ?? 5).some((a) => a.caseId === id),
      );
      seen.push(id);
      attempts.unshift(attempt(id, id === slow ? 10000 : 1000));
    }
    assert.equal(new Set(seen.slice(0, size)).size, size);
    if (size === 12) assert.equal(seen[size], slow);
  }
});

function checkCoverage(sequence, poolSize) {
  const positions = new Map();
  for (const [index, id] of sequence.entries()) {
    const previous = positions.get(id) ?? [];
    if (previous.length === 2) {
      const first = previous.shift();
      assert.equal(
        new Set(sequence.slice(first, index)).size,
        poolSize,
        id + " appeared three times before every case was shown",
      );
    }
    previous.push(index);
    positions.set(id, previous);
  }
}

for (const type of ["OLL", "PLL"])
  test(type + " covers the learned pool before any third appearance", (t) => {
    t.mock.method(Math, "random", () => 0);
    const pool = cases.filter((c) => c.type === type);
    for (const size of [9, pool.length]) {
      const learned = pool.slice(0, size).map((c) => c.id);
      const attempts = [];
      const sequence = [];
      for (let i = 0; i < size * 4; i++) {
        const moves = knownPracticeSetup(cases, learned, type, "", attempts);
        const id = identifyCase(moves, type).id;
        sequence.push(id);
        attempts.unshift(attempt(id, id === learned[0] ? 10000 : 1000));
      }
      assert.equal(
        sequence[0],
        sequence[type === "OLL" && size === 57 ? 10 : 6],
        "a second appearance is still possible",
      );
      checkCoverage(sequence, size);
    }
  });

test("ZBLL reviews cannot cause a third appearance across shuffles", (t) => {
  t.mock.method(Math, "random", () => 0);
  const set = { ...zbllSet(), cases: zbllSet().cases.slice(0, 14) };
  const attempts = history(set.cases);
  set.cases.reverse();
  const next = zbllDeck(set, true);
  const sequence = Array.from(
    { length: 90 },
    () => identifyZbll(next(attempts)).id,
  );
  checkCoverage(sequence, set.cases.length);
});

test("restoring coverage uses only this session's execution solves", () => {
  const { practiceOrder } = load("practice");
  const attempts = [
    { ...attempt("A"), id: "other" },
    { ...attempt("B"), id: "quiz", mode: "full" },
    { ...attempt("C"), id: "here" },
  ];
  assert.deepEqual(practiceOrder(attempts, [{ id: "here" }, { id: "quiz" }]), [
    "C",
  ]);
});

test("OLL reviews only the slowest eligible cases and covers 57 in at most 62 draws", (t) => {
  t.mock.method(Math, "random", () => 0);
  const pool = cases.filter((c) => c.type === "OLL");
  const times = pool.map((c, i) =>
    attempt(c.id, i < 6 ? 6000 + i * 1000 : 1000),
  );
  const order = [];
  const seen = new Set();
  const reviews = [];
  while (seen.size < pool.length && order.length < 62) {
    const id = nextOll(pool, times, order).id;
    if (seen.has(id)) reviews.push(id);
    seen.add(id);
    order.unshift(id);
  }
  assert.equal(seen.size, 57);
  // At the first review the slowest case is still within the five-case gap.
  assert.deepEqual(
    reviews,
    [4, 5, 3, 2, 1].map((i) => pool[i].id),
  );
  checkCoverage(order.reverse(), 57);
});

test("OLL equal times, missing history, and isolated outliers do not create repeats", () => {
  const pool = cases.filter((c) => c.type === "OLL");
  const equal = pool.flatMap((c) => Array(3).fill(attempt(c.id)));
  for (const times of [[], equal, [attempt(pool[0].id, 10000), ...equal]]) {
    const order = [];
    for (let i = 0; i < 57; i++) order.unshift(nextOll(pool, times, order).id);
    assert.equal(new Set(order).size, 57);
  }
});

test("all trainers respect the selected pool size and prevent three-peats", () => {
  for (const type of ["OLL", "PLL", "ZBLL"]) {
    for (let size = 1; size <= 9; size++) {
      const pool = (
        type === "ZBLL" ? zbllSet().cases : cases.filter((c) => c.type === type)
      ).slice(0, size);
      const learned = pool.map((c) => c.id);
      const next =
        type === "ZBLL" ? zbllDeck({ ...zbllSet(), cases: pool }, true) : null;
      const attempts = [];
      const sequence = [];
      for (let i = 0; i < 4 * size; i++) {
        const id = next
          ? identifyZbll(next(attempts)).id
          : identifyCase(
              knownPracticeSetup(cases, learned, type, "", attempts),
              type,
            ).id;
        assert.ok(learned.includes(id));
        assert.ok(
          !sequence.slice(Math.max(0, i - minimumGap[size])).includes(id),
        );
        sequence.push(id);
        attempts.unshift(attempt(id, id === learned[0] ? 10000 : 1000));
      }
      assert.equal(new Set(sequence).size, size);
      checkCoverage(sequence, size);
    }
  }
});
