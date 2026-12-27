const test = require("node:test");
const assert = require("node:assert/strict");
const Cube = require("../vendor/cubejs");
const load = require("../scripts/load-domain.cjs");
const {
  zbllSet,
  zbllDeck,
  identifyZbll,
  zbllExecutions,
  zbllHint,
  zbllAttemptNames,
  zbllPracticeSet,
} = load("zbllTraining");
const { AUFS } = load("lastLayer");
const catalog = require("../content/zbll.json");

test("ZBLL decks cover the entire selected family or group once per shuffle", () => {
  const all = catalog.flatMap((f) => f.groups.flatMap((g) => g.cases));
  function check(key, expected) {
    const set = zbllSet(key);
    assert.equal(set.id, key);
    const ids = expected.map((c) => c.id).sort();
    assert.deepEqual(set.cases.map((c) => c.id).sort(), ids);
    const next = zbllDeck(set);
    let last;
    for (let i = 0; i < 2; i++) {
      const seen = [];
      for (let j = 0; j < ids.length; j++) {
        const scramble = next();
        assert.doesNotMatch(scramble, /[SEy]/);
        const current = identifyZbll(scramble);
        assert.ok(current, scramble);
        assert.notEqual(current.id, last);
        seen.push(current.id);
        last = current.id;
      }
      assert.deepEqual(seen.sort(), ids);
    }
  }
  assert.equal(all.length, 472);
  check("all", all);
  for (const f of catalog) {
    check(
      f.family,
      f.groups.flatMap((g) => g.cases),
    );
    f.groups.forEach((g, i) => check(f.family + (i + 1), g.cases));
  }
  assert.equal(zbllSet("H5"), zbllSet("all"));
});

test("all ZBLL solutions identify the correct timed case at every U alignment", () => {
  for (const c of zbllSet().cases)
    for (const alg of c.algorithms) {
      const setup = Cube.inverse(alg);
      for (const pre of AUFS)
        for (const post of AUFS) {
          const moves = [pre, setup, post].filter(Boolean).join(" ");
          assert.equal(identifyZbll(moves)?.id, c.id, moves);
        }
    }
  for (const invalid of [
    "",
    "U",
    "R",
    "wrong",
    "F R U R' U' F'",
    "M2 U M2 U2 M2 U M2",
  ])
    assert.equal(identifyZbll(invalid), null);
});

test("ZBLL execution stats isolate sets and ignore other events and quizzes", () => {
  const a = zbllSet("H1").cases[0],
    b = zbllSet("H4").cases[0],
    c = zbllSet("T1").cases[0];
  const attempts = [a, b, c, { id: "pll-t" }].map((item) => ({
    caseId: item.id,
    mode: "execution",
  }));
  attempts.push({ caseId: a.id, mode: "full" });
  assert.deepEqual(
    zbllExecutions(zbllSet("H1").cases, attempts),
    attempts.slice(0, 1),
  );
  assert.deepEqual(
    zbllExecutions(zbllSet("H").cases, attempts),
    attempts.slice(0, 2),
  );
  assert.deepEqual(
    zbllExecutions(zbllSet().cases, attempts),
    attempts.slice(0, 3),
  );
});

test("ZBLL hints use the saved solution aligned to the scramble, including left and slice options", () => {
  for (const c of zbllSet().cases) {
    const setup = "U2 " + Cube.inverse(c.algorithms[1]) + " U'";
    for (const moves of c.algorithms) {
      const hint = zbllHint(setup, { [c.id]: ["retired", moves] });
      assert.equal(hint.moves, moves);
      assert.equal(hint.name, c.name);
      assert.equal(hint.restore, "");
      assert.ok(
        new Cube()
          .move(setup)
          .move(hint.before)
          .move(hint.moves)
          .move(hint.after)
          .isSolved(),
      );
    }
    assert.equal(zbllHint(setup, {}).moves, c.algorithms[0]);
  }
});
test("practice history finds cases by group or case name", () => {
  const { selectSolves } = load("solveList");
  const rows = zbllSet("Pi").cases.map((c) => ({
    id: c.name,
    caseId: c.id,
    mode: "execution",
    timeMs: 3000,
    penalty: "none",
    scramble: c.setup,
    createdAt: 123,
  }));
  const caseNames = zbllAttemptNames(rows);
  const search = (query) =>
    selectSolves(rows, {
      query,
      caseNames,
      sort: "date",
      direction: "ascending",
      hasPenalty: false,
      hasComment: false,
    });
  assert.equal(search("pi1").length, 12);
  assert.equal(search("PI1.02")[0].id, "Pi1.02");
});

test("learned-only practice intersects every ZBLL selection without changing the catalog", () => {
  const known = zbllSet()
    .cases.filter((_, i) => i % 3 === 0)
    .map((c) => c.id);
  const learned = ["oll-01", "pll-ua", "zbll-retired", ...known, known[0]];
  const keys = [
    "all",
    ...catalog.flatMap((f) => [
      f.family,
      ...f.groups.map((_, i) => f.family + (i + 1)),
    ]),
  ];
  assert.equal(keys.length, 48);
  for (const key of keys) {
    const scope = zbllSet(key);
    const expected = scope.cases
      .filter((c) => known.includes(c.id))
      .map((c) => c.id);
    const selected = zbllPracticeSet(key, learned);
    assert.deepEqual(
      selected.cases.map((c) => c.id),
      expected,
    );
    const next = zbllDeck(selected);
    assert.deepEqual(
      expected.map(() => identifyZbll(next()).id).sort(),
      expected.sort(),
    );
    assert.equal(zbllPracticeSet(key, learned, false), scope);
  }
  assert.equal(zbllSet().cases.length, 472);
});
test("empty ZBLL selections do not generate scrambles, and a single learned case repeats safely", () => {
  const a = zbllSet("H1").cases[0];
  const b = zbllSet("H4").cases[0];
  const known = [a.id, b.id];
  assert.equal(zbllDeck(zbllPracticeSet("T", known))(), "");
  assert.equal(zbllDeck(zbllPracticeSet("H2", known))(), "");
  assert.equal(
    zbllDeck(zbllPracticeSet(undefined, ["oll-01", "pll-ua"]))(),
    "",
  );
  const next = zbllDeck(zbllPracticeSet("H4", known));
  for (let i = 0; i < 8; i++) assert.equal(identifyZbll(next()).id, b.id);
  const attempts = [a, b].map((c) => ({ caseId: c.id, mode: "execution" }));
  const after = zbllPracticeSet("H", [a.id]);
  assert.deepEqual(zbllExecutions(after.cases, attempts), [attempts[0]]);
  assert.equal(attempts.length, 2);
});
