const { test } = require("node:test");
const assert = require("node:assert/strict");
const { executionSetup, knownPracticeSetup, identifyCase } =
  require("../scripts/load-domain.cjs")("content");
const cases = require("../content/cases.json");

test("practice sessions draw only from learned cases of the matching type", () => {
  for (const [type, learned] of [
    ["OLL", ["oll-01", "oll-21"]],
    ["PLL", ["pll-aa", "pll-f"]],
  ]) {
    let previous = "";
    for (let i = 0; i < 20; i++) {
      const scramble = knownPracticeSetup(cases, learned, type, previous);
      const item = identifyCase(scramble, type);
      assert.ok(item);
      assert.ok(learned.includes(item.id));
      assert.notEqual(scramble, previous);
      previous = scramble;
    }
  }
});

test("practice sessions do not create a scramble without learned cases", () => {
  assert.equal(knownPracticeSetup(cases, [], "OLL"), null);
  assert.equal(knownPracticeSetup(cases, [], "PLL"), null);
});

test("trainer scrambles never contain y rotations or S or E moves", (t) => {
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  for (const item of cases) {
    // Step finely enough to reach every setup at every U alignment.
    const steps = (item.setups.length + 1) * 8;
    for (let i = 0; i < steps; i++) {
      roll = i / steps;
      const scramble = executionSetup(item);
      assert.doesNotMatch(scramble, /[SEy]/, item.id);
      assert.equal(identifyCase(scramble, item.type)?.id, item.id);
    }
  }
});

test("a custom case with only S-move setups falls back to the bundled bank", () => {
  const item = cases.find((c) => c.id === "oll-32");
  // Rewrite F as a wide turn and an inverse slice, independent of which
  // built-in setup currently illustrates the case.
  const setup = item.setups
    .find((s) => /\bF\b(?!')/.test(s.moves))
    .moves.replace(/\bF\b(?!')/, "f S'");
  assert.equal(identifyCase(setup, "OLL")?.id, item.id);
  const scramble = executionSetup({ ...item, setup, setups: [] });
  assert.doesNotMatch(scramble, /[SEy]/);
  assert.equal(identifyCase(scramble, "OLL")?.id, "oll-32");
});

const Cube = require("../vendor/cubejs");
const { trainerSetup, xRotationHint } = require("../scripts/load-domain.cjs")(
  "lastLayer",
);

test("replacing y rotations preserves every sticker of each trainer setup", () => {
  const setups = cases.flatMap((c) => [
    c.setup,
    ...c.setups.map((s) => s.moves),
  ]);
  for (const moves of setups.filter((m) => m.includes("y"))) {
    const result = trainerSetup(moves);
    assert.doesNotMatch(result, /y/);
    assert.match(result, /^U/);
    assert.equal(
      new Cube().move(result).asString(),
      new Cube().move(moves).asString(),
      moves,
    );
  }
});

test("first x cue follows yellow up and green front even after starting U turns", () => {
  assert.equal(
    xRotationHint("U2 x R x'"),
    "After x, face the white center with green on top.",
  );
  assert.equal(
    xRotationHint("U x' R x"),
    "After x', face the yellow center with blue on top.",
  );
  assert.equal(
    xRotationHint("x2 R"),
    "After x2, face the blue center with white on top.",
  );
  assert.equal(xRotationHint("U2 R U'"), null);
});
