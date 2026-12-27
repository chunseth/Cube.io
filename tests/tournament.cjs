const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("../scripts/load-domain.cjs");
const {
  HOUR,
  multiLimit,
  resizeSet,
  prepareSet,
  completeSet,
  scrambleText,
  readSolution,
  judgeSolution,
  finishAttempt,
} = load("tournament");
const { eventScore } = load("eventMilestones");

test("Multi-Blind keeps distinct ordered scrambles on resize, replacement and scoring", async () => {
  assert.throws(() => resizeSet(1));
  assert.throws(() => resizeSet(2.5));
  assert.equal(resizeSet(100).count, 100);
  const draft = resizeSet(3);
  const values = ["R", "R", "U", "F", "B"];
  const progress = [];
  const fill = (set) =>
    prepareSet(
      set,
      async () => values.shift(),
      () => false,
      (n) => progress.push(n),
    );
  const ready = await fill(draft);
  assert.deepEqual(ready.scrambles, ["R", "U", "F"]);
  assert.deepEqual(progress, [1, 2, 3]);
  assert.equal(completeSet(draft), false);
  assert.equal(completeSet(ready), true);
  assert.deepEqual(resizeSet(2, ready).scrambles, ["R", "U"]);
  assert.deepEqual(resizeSet(4, ready).scrambles, ready.scrambles);
  const changed = await fill({ ...ready, scrambles: ["R", "", "F"] });
  assert.deepEqual(changed.scrambles, ["R", "B", "F"]);
  assert.deepEqual([2, 3, 6, 9].map(multiLimit), [
    1200000,
    1800000,
    HOUR,
    HOUR,
  ]);
  assert.throws(
    () => finishAttempt({ ...draft, startedAt: 10 }, 25),
    /Missing/,
  );
  const logged = finishAttempt({ ...changed, startedAt: 10 }, 10 + HOUR);
  assert.equal(logged.timeMs, 1800000);
  assert.equal(logged.createdAt, 1800010);
  assert.equal(scrambleText(logged), "1. R\n2. B\n3. F");
  const points = (attempted) =>
    eventScore("333mbf", {
      ...logged,
      score: { event: "333mbf", solved: 2, attempted },
    });
  assert.equal(points(3), 1);
  assert.equal(points(4), null);
});

test("Multi-Blind stops abandoned work and bounds duplicate retries", async () => {
  let cancelled = false;
  const result = await prepareSet(
    resizeSet(2),
    async () => {
      cancelled = true;
      return "R";
    },
    () => cancelled,
    () => assert.fail(),
  );
  assert.equal(result, undefined);
  await assert.rejects(
    prepareSet(
      resizeSet(2),
      async () => "F",
      () => false,
      () => {},
    ),
    /distinct/,
  );
});

test("Fewest Moves distinguishes wide turns from ordinary letters, excludes rotations from score and caps execution at 80", () => {
  assert.deepEqual(readSolution("r 2Uw F2’ x Y' Z2"), {
    notation: "r u F2 x y' z2",
    moves: 3,
  });
  assert.equal(readSolution("R2 Uw").notation, "R2 u");
  assert.equal(readSolution("Rw " + "x ".repeat(79)).moves, 1);
  assert.match(readSolution("Rw " + "x ".repeat(80)).error, /80/);
  for (const text of ["", "x z", "R3", "M", "S2", "E'", "R2w", "3Rw"])
    assert.ok(readSolution(text).error, text);
});

test("Fewest Moves checks submissions at early finish and expiry and retains the written solution", () => {
  const scramble = "R U R' U'";
  const solution = (scramble + " ").repeat(5).trim();
  assert.deepEqual(judgeSolution(scramble, solution), { moves: 20 });
  assert.match(judgeSolution(scramble, "U R U' R' x").reason, /reverses/);
  assert.match(judgeSolution(scramble, "R").reason, /unsolved/);
  const draft = { event: "333fm", startedAt: 10, scramble, solution };
  const early = finishAttempt(draft, 1100);
  assert.equal(early.timeMs, 1090);
  assert.equal(early.details.solution, solution);
  assert.equal(eventScore("333fm", early), 20);
  assert.equal(eventScore("333fm", finishAttempt(draft, HOUR + 99)), 20);
  const timedOut = finishAttempt({ ...draft, solution: "" }, HOUR + 99);
  assert.equal(timedOut.timeMs, HOUR);
  assert.equal(timedOut.penalty, "DNF");
  assert.match(timedOut.details.reason, /No solution/);
  assert.equal(eventScore("333fm", timedOut), null);
});

test("FMC preserves mixed-case notation in the written solution and distinguishes wide turns", () => {
  for (const prime of ["'", "‘", "’"]) {
    const solution = "r U" + prime + " f R";
    assert.equal(readSolution(solution).notation, "r U' f R");
    const draft = { event: "333fm", startedAt: 10, scramble: "R", solution };
    assert.equal(finishAttempt(draft, 1000).details.solution, solution);
  }
  assert.equal(readSolution("r Rw R").notation, "r r R");
});
