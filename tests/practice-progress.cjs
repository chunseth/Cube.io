const { test } = require("node:test");
const assert = require("node:assert/strict");
const { practiceSingleRecords, practiceCaseTitle } =
  require("../scripts/load-domain.cjs")("progress");
const solve = (id, timeMs, penalty = "none") => ({
  id,
  timeMs,
  penalty,
  scramble: `R U${id === "a" ? "" : "2"} R'`,
  createdAt: 1,
  source: "timer",
});

test("practice records retain each extreme's original solve and scramble", () => {
  const slow = solve("a", 9000);
  const fast = solve("b", 3000);
  const middle = solve("c", 6000);
  const solves = [middle, slow, fast];
  assert.deepEqual(practiceSingleRecords(solves), {
    bestSingle: fast,
    worstSingle: slow,
  });
  assert.deepEqual(solves, [middle, slow, fast]);
});

test("practice records rank adjusted times and treat DNF as worst", () => {
  const plusTwo = solve("a", 3000, "+2");
  const clean = solve("b", 4000);
  assert.deepEqual(practiceSingleRecords([plusTwo, clean]), {
    bestSingle: clean,
    worstSingle: plusTwo,
  });
  const dnf = solve("c", 1000, "DNF");
  assert.deepEqual(practiceSingleRecords([plusTwo, clean, dnf]), {
    bestSingle: clean,
    worstSingle: dnf,
  });
  assert.deepEqual(practiceSingleRecords([dnf]), {
    bestSingle: null,
    worstSingle: dnf,
  });
});

test("practice records handle empty sessions, one solve, and tied display times", () => {
  assert.deepEqual(practiceSingleRecords([]), {
    bestSingle: null,
    worstSingle: null,
  });
  const first = solve("a", 3019);
  assert.deepEqual(practiceSingleRecords([first]), {
    bestSingle: first,
    worstSingle: first,
  });
  const tied = solve("b", 3011);
  assert.deepEqual(practiceSingleRecords([first, tied]), {
    bestSingle: first,
    worstSingle: first,
  });
});

test("trainer records use session PBs, ignoring outliers, DNFs and other sessions", () => {
  const fast = solve("fast", 2000);
  const outlier = solve("outlier", 20000);
  const pb = solve("pb", 1500, "+2");
  const slower = solve("slower", 4000);
  const dnf = solve("dnf", 8000, "DNF");
  const outside = solve("outside", 1000);
  const attempts = [fast, outlier, pb, slower, dnf, outside].map((s, i) => ({
    ...s,
    mode: "execution",
    caseId: ["A", "A", "B", "B", "C", "B"][i],
  }));
  for (const type of ["OLL", "PLL", "ZBLL"]) {
    assert.deepEqual(
      practiceSingleRecords([outlier, slower, fast, pb, dnf], type, attempts),
      {
        bestSingle: fast,
        worstSingle: pb,
        bestCaseId: "A",
        worstCaseId: "B",
      },
    );
    assert.equal(
      practiceSingleRecords([outlier, fast], type, attempts).worstSingle,
      fast,
    );
    assert.equal(
      practiceSingleRecords([dnf], type, attempts).worstSingle,
      null,
    );
  }
});

test("older trainer solves group by case across U alignments without attempt links", () => {
  const cases = require("../content/cases.json");
  const { zbllCases } = require("../scripts/load-domain.cjs")("zbllTraining");
  for (const type of ["OLL", "PLL", "ZBLL"]) {
    const [a, b] =
      type === "ZBLL" ? zbllCases : cases.filter((c) => c.type === type);
    const fast = { ...solve("a", 2000), scramble: a.setup };
    const outlier = { ...solve("b", 18000), scramble: a.setup + " U2" };
    const slow = { ...solve("c", 4000), scramble: b.setup };
    const records = practiceSingleRecords([fast, outlier, slow], type);
    assert.equal(records.worstSingle, slow);
    const prefix = type === "ZBLL" ? "ZBLL " : "";
    assert.equal(practiceCaseTitle(records.bestCaseId, cases), prefix + a.name);
    assert.equal(
      practiceCaseTitle(records.worstCaseId, cases),
      prefix + b.name,
    );
  }
});
