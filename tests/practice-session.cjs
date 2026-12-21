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

test("trainer scrambles never contain S or E moves", (t) => {
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  for (const item of cases) {
    // Step finely enough to reach every setup at every U alignment.
    const steps = (item.setups.length + 1) * 8;
    for (let i = 0; i < steps; i++) {
      roll = i / steps;
      const scramble = executionSetup(item);
      assert.doesNotMatch(scramble, /[SE]/, item.id);
      assert.equal(identifyCase(scramble, item.type)?.id, item.id);
    }
  }
});

test("a custom case with only S-move setups falls back to the bundled bank", () => {
  const item = cases.find((c) => c.id === "oll-32");
  assert.match(item.setup, /S/);
  const scramble = executionSetup({ ...item, setups: [] });
  assert.doesNotMatch(scramble, /[SE]/);
  assert.equal(identifyCase(scramble, "OLL")?.id, "oll-32");
});
