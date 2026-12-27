const { test } = require("node:test");
const assert = require("node:assert/strict");
const Cube = require("../vendor/cubejs");
const {
  solvedStickers,
  parseTurns,
  turnStickers,
  animationRig,
} = require("../.test-build/domain/algorithmAnimation");
const faceIndex = (p, n) => {
  const [x, y, z] = p.map(Math.round);
  const [nx, ny, nz] = n.map(Math.round);
  if (ny === 1) return (z + 1) * 3 + x + 1;
  if (nx === 1) return 9 + (1 - y) * 3 + 1 - z;
  if (nz === 1) return 18 + (1 - y) * 3 + x + 1;
  if (ny === -1) return 27 + (1 - z) * 3 + x + 1;
  if (nx === -1) return 36 + (1 - y) * 3 + z + 1;
  return 45 + (1 - y) * 3 + 1 - x;
};
test("every supported turn transports yellow-layer stickers exactly like cubejs", () => {
  for (const move of "U R F D L B M E S x y z u r f d l b".split(" ")) {
    for (const suffix of ["", "'", "2"]) {
      const token = move + suffix;
      const stickers = turnStickers(
        solvedStickers("PLL"),
        parseTurns(token)[0],
      );
      const state = new Cube().move(token).asString();
      for (const s of stickers) {
        const normal = s.corners.reduce(
          (a, p) => a.map((v, i) => v + p[i] / 4),
          [0, 0, 0],
        );
        // Normal axis is the only mean coordinate with absolute value one.
        const n = normal.map((v) =>
          Math.abs(Math.abs(v) - 1) < 1e-6 ? Math.sign(v) : 0,
        );
        assert.equal(
          state[faceIndex(s.center, n)],
          s.color,
          token + " sticker " + s.id,
        );
      }
    }
  }
});
test("inverse setups replay to solved geometry with the requested masks", () => {
  for (const type of ["OLL", "PLL"]) {
    const rig = animationRig("(R U R' U') Fw2 M' x y2 z'", type);
    assert.equal(rig.frames[0].length, 54);
    assert.equal(
      rig.frames[0].filter((s) => !s.muted).length,
      type === "OLL" ? 9 : 21,
    );
    assert.equal(
      rig.frames[0].filter((s) => s.muted).length,
      type === "OLL" ? 45 : 33,
    );
    let expected = solvedStickers(type);
    const orientation = Cube.inverse(
      new Cube().move("R U R' U' f2 M' x y2 z'").upright(),
    );
    if (orientation)
      for (const turn of parseTurns(orientation))
        expected = turnStickers(expected, turn);
    rig.frames.at(-1).forEach((s, i) => {
      s.corners
        .flat()
        .forEach((v, j) =>
          assert.ok(Math.abs(v - expected[i].corners.flat()[j]) < 1e-8),
        );
    });
  }
});

function stickerState(stickers) {
  const state = Array(54);
  for (const s of stickers) {
    const normal = s.corners.reduce(
      (a, p) => a.map((v, i) => v + p[i] / 4),
      [0, 0, 0],
    );
    const n = normal.map((v) =>
      Math.abs(Math.abs(v) - 1) < 1e-6 ? Math.sign(v) : 0,
    );
    state[faceIndex(s.center, n)] = s.color;
  }
  return state.join("");
}
test("all catalog animations begin with canonical centers and their intended last-layer case", () => {
  const {
    caseSignature,
    normalizeMoves,
  } = require("../.test-build/domain/lastLayer");
  const cases = require("../content/cases.json");
  let rotations = 0;
  for (const c of cases)
    for (const algorithm of c.algorithms) {
      const rig = animationRig(algorithm, c.type);
      const start = stickerState(rig.frames[0]);
      const cube = Cube.fromString(start);
      const label = c.id + ": " + algorithm;
      assert.deepEqual(cube.center, [0, 1, 2, 3, 4, 5], label);
      assert.equal(caseSignature(cube, c.type), c.signature, label);
      if (c.type === "PLL") {
        assert.equal(start.slice(0, 9), "UUUUUUUUU", label);
        for (const s of rig.frames[0])
          assert.equal(s.muted, Math.round(s.center[1]) !== 1, label);
      }
      const execution = cube.clone();
      for (let i = 0; i < rig.turns.length; i++) {
        execution.move(rig.turns[i].token);
        assert.equal(
          stickerState(rig.frames[i + 1]),
          execution.asString(),
          label + " move " + i,
        );
      }
      assert.ok(execution.isSolved(), label);
      if (/[xz]/.test(normalizeMoves(algorithm))) rotations++;
    }
  assert.ok(rotations > 0);
});

test("every OLL and PLL playback starts at the displayed angle and finishes upright", () => {
  const { solutionAlignment } = require("../.test-build/domain/lastLayer");
  for (const c of require("../content/cases.json")) {
    const visible = (state) =>
      c.type === "OLL" ? state.replace(/[^U]/g, "-") : state;
    const diagram = visible(new Cube().move(c.setup).asString());
    for (const moves of c.algorithms) {
      const { before, restore, after } = solutionAlignment(
        c.setup,
        moves,
        c.type,
      );
      const sequence = [before, moves, restore, after]
        .filter(Boolean)
        .join(" ");
      const rig = animationRig(sequence, c.type);
      const label = c.id + ": " + sequence;
      assert.equal(visible(stickerState(rig.frames[0])), diagram, label);
      assert.equal(
        stickerState(rig.returnFrames.at(-1)),
        new Cube().asString(),
        label,
      );
    }
  }
});

test("unrestored x and z rotations preserve a valid PLL starting state", () => {
  const { caseSignature } = require("../.test-build/domain/lastLayer");
  const c = require("../content/cases.json").find((c) => c.id === "pll-t");
  for (const rotation of ["x", "x'", "x2", "z", "z'", "z2", "x z'", "z x'"]) {
    const rig = animationRig(c.algorithms[0] + " " + rotation, "PLL");
    const state = stickerState(rig.frames[0]);
    assert.equal(state.slice(0, 9), "UUUUUUUUU", rotation);
    assert.equal(
      caseSignature(Cube.fromString(state), "PLL"),
      c.signature,
      rotation,
    );
    assert.ok(
      Cube.fromString(stickerState(rig.frames.at(-1))).isSolved(),
      rotation,
    );
  }
});

test("presentation return undoes net x rotations without adding algorithm moves", () => {
  for (const [algorithm, count] of [
    ["R U x", 1],
    ["R U x'", 1],
    ["x2", 1],
    ["x R x'", 0],
    ["R U", 0],
    ["z", 0],
  ]) {
    const rig = animationRig(algorithm, "PLL");
    assert.deepEqual(
      rig.turns.map((t) => t.token),
      algorithm.split(" "),
    );
    assert.equal(rig.returnTurns.length, count);
    assert.ok(rig.returnTurns.every((t) => t.token === ""));
    if (count) {
      const netAngle = rig.turns
        .filter((t) => t.token[0] === "x")
        .reduce((sum, t) => sum + t.angle, 0);
      const expected = turnStickers(rig.frames.at(-1), {
        axis: 0,
        layers: [-1, 0, 1],
        angle: -netAngle,
      });
      rig.returnFrames
        .at(-1)
        .forEach((s, i) =>
          s.corners
            .flat()
            .forEach((v, j) =>
              assert.ok(Math.abs(v - expected[i].corners.flat()[j]) < 1e-8),
            ),
        );
    }
  }
});

test("all ZBLL previews start at the exact diagram and end solved", () => {
  const catalog = require("../content/zbll.json");
  const audit = require("../content/zbll-verification.json");
  const solved = new Cube().asString();
  for (const family of catalog)
    for (const g of family.groups)
      for (const c of g.cases) {
        const diagram = new Cube().move(c.setup).asString();
        for (const { before, moves, after } of audit.audit.find(
          (r) => r.caseId === c.id,
        ).results) {
          const rig = animationRig(
            [before, moves, after].filter(Boolean).join(" "),
            "ZBLL",
          );
          assert.equal(stickerState(rig.frames[0]), diagram, c.id);
          assert.equal(stickerState(rig.frames.at(-1)), solved, c.id);
        }
      }
});

const {
  initialPlayback,
  advancePlayback,
  togglePlayback,
  seekToMove,
  playbackFrame,
} = require("../.test-build/domain/algorithmAnimation");

test("pause freezes partial turns and 3× seeks reverse smoothly and stop after the tapped move", () => {
  const rig = animationRig("R U R' U' F2", "PLL");
  const n = rig.turns.length;
  const advance = (s, ms) => advancePlayback(s, ms, n);
  const seek = (s, move) => seekToMove(s, move, n);
  const frame = (s) => playbackFrame(rig, s);
  const mid = advance(initialPlayback, 700 + 280);
  const paused = togglePlayback(mid, n);
  assert.equal(advance(paused, 10000), paused);
  assert.deepEqual(
    frame(paused).stickers,
    turnStickers(rig.frames[0], rig.turns[0], 0.5),
  );
  assert.deepEqual(togglePlayback(paused, n), mid);
  const forward = advance(seek(paused, 5), 560);
  assert.equal(forward.time, mid.time + 3 * 560);
  assert.equal(frame(forward).move, 4);
  const reverse = seek(forward, 1);
  assert.deepEqual(frame(reverse), frame(forward));
  assert.deepEqual(frame(advance(reverse, 280)), frame(advance(mid, 840)));
  const landed = advance(reverse, 500);
  assert.equal(landed.mode, "paused");
  assert.equal(frame(landed).move, 1);
  assert.deepEqual(frame(landed).stickers, rig.frames[1]);
  assert.equal(advance(landed, 10000), landed);
  assert.deepEqual(
    frame(advance(togglePlayback(landed, n), 560)).stickers,
    rig.frames[2],
  );
  const end = advance(seek(landed, n), 900);
  assert.ok(frame(end).complete);
  assert.equal(end.mode, "paused");
  assert.equal(togglePlayback(end, n), initialPlayback);
  assert.deepEqual(frame(advance(seek(end, 0), 1000)).stickers, rig.frames[0]);
});

test("custom previews include setup alignment, orientation restoration and final U adjustment", () => {
  const load = require("../scripts/load-domain.cjs");
  const { checkSolution } = load("solutionOrder");
  const cases = require("../content/cases.json");
  for (const item of [
    cases[0],
    cases.find((c) => c.id === "pll-aa"),
    load("zbllTraining").zbllCases[0],
  ]) {
    const { sequence } = checkSolution(item, "U " + item.algorithms[0] + " x");
    const rig = animationRig(sequence, item.type);
    const visible = (state) =>
      item.type === "OLL" ? state.replace(/[^U]/g, "-") : state;
    assert.equal(
      visible(stickerState(rig.frames[0])),
      visible(new Cube().move(item.setup).asString()),
    );
    assert.equal(stickerState(rig.frames.at(-1)), new Cube().asString());
    const n = rig.turns.length;
    let state = initialPlayback;
    for (const target of [n, 1, n - 1, 0]) {
      state = advancePlayback(seekToMove(state, target, n), n * 560, n);
      assert.equal(state.mode, "paused");
      assert.deepEqual(playbackFrame(rig, state).stickers, rig.frames[target]);
    }
  }
});
