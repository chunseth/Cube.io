// An independent replay engine. Never use cubejs to decide whether a
// solution passed this audit. Check every legal state, including symmetries.
import assert from "node:assert/strict";
import { KPattern } from "cubing/kpuzzle";
import { cube3x3x3 } from "cubing/puzzles";

const aufs = ["", "U", "U2", "U'"];
function permutations(xs) {
  if (!xs.length) return [[]];
  return xs.flatMap((x) =>
    permutations(xs.filter((y) => y !== x)).map((rest) => [x, ...rest]),
  );
}
function parity(p) {
  return (
    p.reduce((n, x, i) => n + p.slice(i + 1).filter((y) => x > y).length, 0) % 2
  );
}
const perms = permutations([0, 1, 2, 3]);
function orientedAndF2L({ patternData: { CORNERS, EDGES, CENTERS } }) {
  return (
    CENTERS.pieces.every((x, i) => x === i) &&
    [CORNERS, EDGES].every(
      (orbit) =>
        orbit.orientation.every((x) => !x) &&
        orbit.pieces.every((x, i) => i < 4 || x === i),
    )
  );
}

function allStates(kp, c, reference) {
  const states = new Map();
  function add(pattern) {
    const { CORNERS, EDGES } = pattern.patternData;
    const key = [CORNERS, EDGES]
      .map((o) => [o.pieces, o.orientation].join("/"))
      .join("|");
    states.set(key, pattern);
  }
  if (c.type !== "OLL") {
    for (const pre of aufs)
      for (const post of aufs)
        add(
          kp.defaultPattern().applyAlg(pre).applyAlg(reference).applyAlg(post),
        );
  } else {
    // The first four positions in each KPuzzle orbit belong to U.
    // Every matching-parity permutation is legal for each orientation.
    const withPieces = (orbit, pieces) => ({
      ...orbit,
      pieces: [...pieces, ...orbit.pieces.slice(4)],
    });
    for (const turn of aufs) {
      const data = kp
        .defaultPattern()
        .applyAlg(reference)
        .applyAlg(turn).patternData;
      for (const cp of perms)
        for (const ep of perms)
          if (parity(cp) === parity(ep))
            add(
              new KPattern(kp, {
                ...data,
                CORNERS: withPieces(data.CORNERS, cp),
                EDGES: withPieces(data.EDGES, ep),
              }),
            );
    }
  }
  return states;
}

export async function verifySolutions(cases, trainers) {
  const { seen, replays, audit } = await replay(cases, (c) => {
    const jp = trainers.find(
      (j) =>
        j.type === c.type &&
        (c.type === "OLL"
          ? Number(j.name) === c.number
          : j.name + " Perm" === c.name),
    );
    return jp.scrambles[0];
  });
  assert.equal(seen.OLL.size, 215 * 288);
  assert.equal(seen.PLL.size, 284);
  return {
    engine: "cubing/kpuzzle",
    ollStates: seen.OLL.size,
    pllStates: seen.PLL.size,
    replays,
    audit,
  };
}

export async function verifyZbll(catalog) {
  const cases = catalog.flatMap(({ groups }) =>
    groups.flatMap((g) => g.cases.map((c) => ({ ...c, type: "ZBLL" }))),
  );
  assert.equal(cases.length, 472);
  const { seen, replays, audit } = await replay(cases, (c) => c.setup);
  // 26 nontrivial twists, 24 corner permutations, 12 parity-matched edge permutations.
  assert.equal(seen.ZBLL.size, 26 * 24 * 12);
  return { engine: "cubing/kpuzzle", states: seen.ZBLL.size, replays, audit };
}

async function replay(cases, reference) {
  const kp = await cube3x3x3.kpuzzle();
  const solved = kp.defaultPattern();
  const goals = aufs.map((turn) => solved.applyAlg(turn));
  const seen = { OLL: new Set(), PLL: new Set(), ZBLL: new Set() };
  let replays = 0;
  const audit = [];
  for (const c of cases) {
    const states = allStates(kp, c, reference(c));
    for (const key of states.keys()) {
      assert(!seen[c.type].has(key), c.id + " overlaps another case");
      seen[c.type].add(key);
    }
    const diagram = solved.applyAlg(c.setup);
    if (c.type === "ZBLL") {
      const { CORNERS, EDGES, CENTERS } = diagram.patternData;
      assert(
        CENTERS.pieces.every((x, i) => x === i),
        c.id,
      );
      assert(
        EDGES.orientation.every((x) => !x),
        c.id,
      );
      assert(CORNERS.orientation.slice(0, 4).some(Boolean), c.id);
      assert(
        CORNERS.orientation.slice(4).every((x) => !x),
        c.id,
      );
      for (const orbit of [CORNERS, EDGES])
        assert(
          orbit.pieces.slice(4).every((x, i) => x === i + 4),
          c.id,
        );
    }
    const results = [];
    for (const moves of c.algorithms) {
      // Restore centers using only whole-cube rotations, then permit
      // a final U alignment for PLL. All generated paths preserve centers.
      const alg = kp.algToTransformation(moves);
      const oriented = alg.toKPattern().patternData.CENTERS.pieces;
      const rotation = oriented.every((x, i) => x === i)
        ? ""
        : rotationToUpright(alg);
      const variants = aufs.map((before) =>
        kp
          .algToTransformation(before)
          .applyTransformation(alg)
          .applyAlg(rotation),
      );
      function check(pattern) {
        for (const [i, variant] of variants.entries()) {
          const end = pattern.applyTransformation(variant);
          if (!orientedAndF2L(end)) continue;
          if (c.type === "OLL") return { before: aufs[i], after: "" };
          const n = goals.findIndex((g) => end.isIdentical(g));
          if (n >= 0) return { before: aufs[i], after: aufs[(4 - n) % 4] };
        }
        assert.fail(
          c.id +
            " failed: " +
            moves +
            " on " +
            JSON.stringify(pattern.patternData),
        );
      }
      const alignment = check(diagram);
      for (const pattern of states.values()) check(pattern);
      replays += states.size;
      results.push({
        moves,
        ...alignment,
        ...(rotation ? { restore: rotation } : {}),
      });
    }
    audit.push({ caseId: c.id, states: states.size, results });
  }
  return { seen, replays, audit };
}

function rotationToUpright(alg) {
  for (const x of ["", "x", "x2", "x'", "z", "z'"])
    for (const y of ["", "y", "y2", "y'"]) {
      const moves = [x, y].filter(Boolean).join(" ");
      if (
        alg
          .applyAlg(moves)
          .toKPattern()
          .patternData.CENTERS.pieces.every((x, i) => x === i)
      )
        return moves;
    }
  throw new Error("Invalid center orientation");
}
