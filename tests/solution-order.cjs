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
