const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("../scripts/load-domain.cjs");
const { orderedSolutions, selectSolution, moveSolution, resetSolutionOrder } =
  load("solutionOrder");
const { restoreCatalog } = load("catalog");
const { zbllCases, zbllHint } = load("zbllTraining");
const cases = require("../content/cases.json");
const empty = { cases, selected: {}, custom: {} };

test("selecting and reordering solutions works independently for OLL, PLL and ZBLL", () => {
  for (const item of [
    cases[0],
    cases.find((c) => c.id === "pll-aa"),
    zbllCases.find((c) => c.name === "U1.03"),
  ]) {
    const original = [...item.algorithms];
    const [a, b, c] = original;
    let store = selectSolution(empty, item, b);
    assert.equal(orderedSolutions(store, item)[0], b);
    store = selectSolution(store, item, c);
    assert.deepEqual(orderedSolutions(store, item).slice(0, 3), [c, b, a]);
    assert.equal(moveSolution(store, item, c, -1), store);
    store = moveSolution(store, item, b, -1);
    assert.deepEqual(store.selected[item.id], [b, c]);
    store = moveSolution(store, item, a, -1);
    const saved = restoreCatalog(JSON.parse(JSON.stringify(store)));
    assert.deepEqual(
      orderedSolutions({ ...store, ...saved }, item).slice(0, 3),
      [b, a, c],
    );
    assert.deepEqual(orderedSolutions(store, cases[2]), cases[2].algorithms);
    store = selectSolution(store, item, a);
    assert.equal(orderedSolutions(store, item)[0], a);
    store = selectSolution(store, item, a);
    store = resetSolutionOrder(store, item.id);
    assert.deepEqual(orderedSolutions(store, item).slice(0, 3), [b, c, a]);
    assert.deepEqual(item.algorithms, original);
  }
});

test("custom algorithms are promoted once and can be moved like bundled choices", () => {
  const c = cases[0],
    moves = "U " + c.algorithms[0];
  let store = selectSolution(empty, c, moves, true);
  store = selectSolution(store, c, moves, true);
  assert.deepEqual(store.custom[c.id], [moves]);
  assert.equal(orderedSolutions(store, c)[0], moves);
  store = moveSolution(store, c, moves, 1);
  assert.equal(orderedSolutions(store, c)[1], moves);
  store = selectSolution(store, c, c.algorithms[0], true);
  assert.deepEqual(store.custom[c.id], [moves]);
});

test("ZBLL bookmarks and personal order follow replacement grips and trainer hints", () => {
  const c = zbllCases.find((c) => c.name === "U1.03");
  const source = c.algorithmSources.find((s) => s.replaces.length);
  const other = c.algorithms[3];
  const stored = restoreCatalog({
    ...empty,
    selected: { [c.id]: [...source.replaces, other] },
    solutionOrder: { [c.id]: [...source.replaces, other] },
  });
  assert.deepEqual(stored.selected[c.id], [source.moves, other]);
  assert.deepEqual(stored.solutionOrder[c.id], [source.moves, other]);
  const store = moveSolution({ ...empty, ...stored }, c, other, -1);
  assert.equal(
    zbllHint(c.setup, store.selected, store.solutionOrder).moves,
    other,
  );
  assert.equal(zbllHint(c.setup, {}, store.solutionOrder).moves, other);
  assert.equal(zbllHint(c.setup, {}).moves, c.algorithms[0]);
});

test("daily selections learn each case once and deselecting keeps progress", () => {
  const { selectDailySolution } = load("solutionOrder");
  for (const type of ["OLL", "PLL"]) {
    const item = cases.find((c) => c.type === type);
    const [a, b] = item.algorithms;
    let store = selectDailySolution({ ...empty, learned: [] }, item, a);
    assert.deepEqual(store.learned, [item.id]);
    store = selectDailySolution(store, item, b);
    assert.deepEqual(store.selected[item.id], [b, a]);
    assert.deepEqual(store.learned, [item.id]);
    store = selectDailySolution(store, item, b);
    assert.deepEqual(store.selected[item.id], [a]);
    assert.deepEqual(store.learned, [item.id]);
  }
});

const { checkSolution, deleteCustomSolution } = load("solutionOrder");
const customCases = [
  cases[0],
  cases.find((c) => c.id === "pll-aa"),
  zbllCases[0],
];

test("custom entries require proper notation and must solve the selected case", () => {
  for (const item of customCases) {
    const alg = item.algorithms[0];
    for (const bad of [
      "",
      "   ",
      "()",
      "(" + alg,
      alg + " )",
      "() " + alg,
      "Q " + alg,
      "R'' " + alg,
      "R4 " + alg,
      "Mw " + alg,
      "RUR' " + alg,
      "R",
      "U2",
      ...customCases.filter((c) => c !== item).map((c) => c.algorithms[0]),
    ]) {
      assert.ok(checkSolution(item, bad).error, item.id + " " + bad);
      assert.equal(selectSolution(empty, item, bad, true), empty);
    }
    assert.match(checkSolution(item, "Q").error, /Unsupported move/);
    assert.match(checkSolution(item, "R").error, /don’t solve/);
    assert.ok(checkSolution({ ...item, setup: "" }, alg).error);
    const input = " (Rw  Rw’ ) " + alg.replaceAll("'", "′");
    const saved = selectSolution(empty, item, input, true);
    assert.deepEqual(saved.custom[item.id], ["r r' " + alg]);
    assert.equal(
      selectSolution(empty, item, "(" + alg + ")", true).custom[item.id],
      undefined,
    );
  }
});

test("deleting a custom solution removes only that entry from bookmarks and manual order", () => {
  for (const item of customCases) {
    const [a, b] = item.algorithms;
    const moves = "U " + a;
    const other = "U2 " + b;
    let store = selectSolution(
      { ...empty, learned: [item.id] },
      item,
      other,
      true,
    );
    store = selectSolution(store, item, a);
    store = selectSolution(store, item, moves, true);
    store = moveSolution(store, item, moves, 1);
    const order = orderedSolutions(store, item);
    assert.equal(deleteCustomSolution(store, item, a), store);
    assert.equal(deleteCustomSolution(store, item, "missing"), store);
    const saved = deleteCustomSolution(store, item, moves);
    assert.deepEqual(saved.custom[item.id], [other]);
    assert.deepEqual(saved.selected[item.id], [a, other]);
    assert.deepEqual(
      saved.solutionOrder[item.id],
      order.filter((m) => m !== moves),
    );
    assert.deepEqual(saved.learned, [item.id]);
    assert.ok(store.custom[item.id].includes(moves));
    const restored = { ...saved, ...restoreCatalog(saved) };
    assert.deepEqual(
      orderedSolutions(restored, item),
      saved.solutionOrder[item.id],
    );
    assert.ok(!deleteCustomSolution(restored, item, other).custom[item.id]);
  }
});

test("custom ZBLL hints use the timed alignment and skip invalid legacy entries", () => {
  const Cube = require("../vendor/cubejs");
  const item = zbllCases[0];
  const scramble = item.setup + " U2";
  const moves = "U " + item.algorithms[0] + " x";
  const saved = { [item.id]: ["R", moves] };
  const hint = zbllHint(scramble, saved, {}, saved);
  assert.equal(hint.moves, moves);
  assert.ok(
    new Cube()
      .move(scramble)
      .move(hint.before)
      .move(hint.moves)
      .move(hint.restore)
      .move(hint.after)
      .isSolved(),
  );
  assert.equal(zbllHint(scramble, {}, saved, saved).moves, moves);
  assert.equal(zbllHint(scramble, saved, saved, {}).moves, item.algorithms[0]);
});

test("custom algorithms preserve mixed-case face and wide turns", () => {
  const item = cases[0];
  const input = "r U U' r' " + item.algorithms[0];
  const saved = selectSolution(empty, item, input, true);
  assert.deepEqual(saved.custom[item.id], [input]);
  assert.deepEqual(saved.selected[item.id], [input]);
});
