const Cube = require("../vendor/cubejs");
// Paths that place all F2L cubies and centers identically can be joined
// by reversing the second path. Only the last layer can change.
function partialKey({ cp, co, ep, eo, center }, orientedEdges) {
  let key = String.fromCharCode(...center);
  for (let i = 0; i < 8; i++)
    key += String.fromCharCode(cp[i] < 4 ? 0 : 3 * cp[i] + co[i]);
  for (let i = 0; i < 12; i++)
    key += String.fromCharCode(
      ep[i] < 4 ? (orientedEdges ? eo[i] : 0) : 2 * ep[i] + eo[i],
    );
  return key;
}
function search(faces, depth, consider, grip = "", orientedEdges = false) {
  const seen = new Map();
  const cube = new Cube().move(grip);
  const turns = [...faces].map((face) => [face, new Cube().move(face)]);
  function visit(prefix, last, n) {
    if (n) {
      const key = partialKey(cube, orientedEdges);
      const paths = seen.get(key);
      if (paths) {
        for (const other of paths) {
          if (other.split(" ").at(-1)[0] === last) continue;
          const moves = prefix + " " + Cube.inverse(other);
          consider(moves);
          consider(Cube.inverse(moves));
        }
        paths.push(prefix);
      } else seen.set(key, [prefix]);
    }
    if (n === depth) return;
    for (const [face, turn] of turns) {
      // Do not pad solutions with AUF, consecutive turns of the same
      // face or alternate orderings of independent layers.
      if (
        face === last ||
        (!n && !grip && face === "U") ||
        ["LR", "DU", "rR"].includes(last + face)
      )
        continue;
      for (const suffix of ["", "2", "'"]) {
        cube.multiply(turn);
        visit((prefix ? prefix + " " : "") + face + suffix, face, n + 1);
      }
      cube.multiply(turn);
    }
  }
  visit(grip, "", 0);
}
// Mirror the same search through the left/right plane for left-hand options.
function mirror(moves) {
  return moves
    .split(" ")
    .map((token) => {
      const face = token[0];
      if (face === "x") return token;
      const other = { R: "L", L: "R", r: "l" }[face] ?? face;
      return (
        other + (token.endsWith("2") ? "2" : token.endsWith("'") ? "" : "'")
      );
    })
    .join(" ");
}

// A quarter turn of R or U costs ten points. Add a penalty for a
// double turn, especially on the front or bottom, and for changing hands.
const weights = {
  x: 5,
  U: 10,
  R: 10,
  L: 10,
  r: 11,
  l: 11,
  M: 11,
  F: 14,
  f: 17,
  D: 14,
  S: 13,
};
function candidate(moves) {
  const tokens = moves.split(" ");
  const faces = moves.replace(/[2' ]/g, "");
  const left = (faces.match(/[Ll]/g) ?? []).length;
  const right = (faces.match(/[Rr]/g) ?? []).length;
  const switches = faces
    .replace(/[^RLrl]/g, "")
    .toUpperCase()
    .split("")
    .filter((f, i, a) => i && f !== a[i - 1]).length;
  // Favor repeatable three-turn triggers, including their mirrors.
  const triggers = tokens.filter(
    (t, i) =>
      /^[RrLl]'?$/.test(t) &&
      tokens[i + 1]?.startsWith("U") &&
      tokens[i + 2] === (t.endsWith("'") ? t[0] : t + "'"),
  ).length;
  const score =
    (faces.includes("F") && /[lr]/.test(faces) ? 6 : 0) +
    tokens.reduce(
      (n, t) =>
        n + weights[t[0]] + (t.endsWith("2") ? (/[FfD]/.test(t) ? 8 : 3) : 0),
      0,
    ) +
    switches * 4 -
    triggers * 4;
  return { moves, faces, score, left, right };
}

function gripPattern({ faces }) {
  return faces.toUpperCase().replaceAll("LR", "RL").replaceAll("DU", "UD");
}

function similar(first, second) {
  const a = first.split(" "),
    b = second.split(" ");
  // Levenshtein distance on complete turns, including the turn direction.
  if (Math.abs(a.length - b.length) >= 4) return false;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (const token of a) {
    const next = [row[0] + 1];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(
          next[j - 1] + 1,
          row[j] + 1,
          row[j - 1] + Number(token !== b[j - 1]),
        ),
      );
    row = next;
  }
  return row[b.length] < 4;
}

// Compare every intermediate position in a fixed center frame. A rotation
// changes the grip but not the position. Wide turns can change both.
function turnPath(moves, grip = "") {
  const cube = new Cube().move(grip);
  const steps = [];
  for (const token of moves.split(" ")) {
    cube.move(token);
    if (!/^[xyz]/.test(token))
      steps.push(cube.clone().move(cube.upright()).asString());
  }
  return steps.join("");
}

module.exports = { turnPath, search, mirror, candidate, gripPattern, similar };
