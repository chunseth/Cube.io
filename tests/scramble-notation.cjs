const test = require("node:test");
const assert = require("node:assert/strict");
const { events, trainer } = require("../scripts/load-domain.cjs")("events");

test("only trainers retain slices and 3×3 wide moves, and other puzzle notation stays meaningful", async () => {
  const { formatScramble } = await import("../scripts/scramble-filter.mjs");
  for (const event of Object.keys(events)) {
    const setup = "Rw r' M2 E S'";
    assert.equal(formatScramble(event, setup), trainer(event) ? setup : null);
    if (!trainer(event)) {
      for (const move of ["M", "S2", "E'"])
        assert.equal(formatScramble(event, "F " + move + " U"), null);
    }
  }
  for (const event of ["222", "333", "333oh", "333fm"]) {
    assert.equal(formatScramble(event, "R U2 B'"), "R U2 B'");
    assert.equal(formatScramble(event, "R Uw"), null);
  }
  for (const [event, sample] of [
    ["pyram", "U B L u' r l b"],
    ["sq1", "(1, 0) /"],
    ["clock", "UR2+ y2 ALL3-"],
    ["fto", "L BR' BL U"],
    ["skewb", "B R U'"],
  ]) {
    assert.equal(formatScramble(event, sample), sample);
  }
});

test("wide turn notation preserves the original cube state, including blind orientation", async () => {
  const { formatScramble } = await import("../scripts/scramble-filter.mjs");
  const { puzzles, eventInfo } = await import("cubing/puzzles");
  for (const event of [
    "333bf",
    "333mbf",
    "444",
    "444bf",
    "555",
    "555bf",
    "666",
    "777",
  ]) {
    const kp = await puzzles[eventInfo(event).puzzleID].kpuzzle();
    const samples = ["R' Rw U2 Uw2 Fw' Lw2 Bw Dw'", "Fw Dw2", "r u' b2"];
    if (event === "555bf" || Number(event[0]) >= 6)
      samples.push("3Rw2 U 3Fw' 3Uw");
    for (const sample of samples) {
      const text = formatScramble(event, sample);
      if (event.startsWith("333")) assert.doesNotMatch(text, /w/);
      else assert.match(text, /[URFDLB]w/);
      if (Number(event[0]) < 6) assert.doesNotMatch(text, /3[URFDLB]w/);
      assert.doesNotMatch(text, /\b[23][URFDLB](?!w)/);
      assert.ok(
        kp
          .algToTransformation(sample)
          .isIdentical(kp.algToTransformation(text)),
        event + " " + sample,
      );
    }
  }
  for (const event of ["444", "444bf", "555", "555bf", "666", "777"]) {
    assert.equal(formatScramble(event, "R' Rw Uw2 Fw'"), "R' Rw Uw2 Fw'");
    assert.equal(formatScramble(event, "r u' b2"), "Rw Uw' Bw2");
    assert.equal(formatScramble(event, "4Rw"), null);
  }
  for (const event of ["444", "444bf", "555"])
    assert.equal(formatScramble(event, "3Rw"), null);
  assert.equal(formatScramble("555bf", "3Rw"), "Lw x");
  for (const event of ["666", "777"])
    assert.equal(formatScramble(event, "3Fw' Rw 3Uw2"), "3Fw' Rw 3Uw2");
});

test("Megaminx uses single faces with the same pattern up to final grip", async () => {
  const { formatScramble } = await import("../scripts/scramble-filter.mjs");
  const { puzzles } = await import("cubing/puzzles");
  const kp = await puzzles.megaminx.kpuzzle();
  const sample = "R++ D-- R-- D++ R-- D-- U'\nR++ D++ R-- D-- U";
  const text = formatScramble("minx", sample);
  assert.doesNotMatch(text, /[+-]/);
  const rotations = "Lv2' Uv2 Lv2 Uv2' Lv2 Uv2 Lv2' Uv2' Lv2 Uv2";
  assert.ok(
    kp
      .algToTransformation(sample)
      .isIdentical(kp.algToTransformation(text + " " + rotations)),
  );
});
