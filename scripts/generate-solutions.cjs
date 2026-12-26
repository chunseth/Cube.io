// Search from solved without a source catalog or a seed algorithm list.
const Cube = require("../vendor/cubejs");
const { caseSignature, lastLayerOriented } =
  require("./load-domain.cjs")("lastLayer");

const {
  search,
  mirror,
  candidate,
  gripPattern,
  similar,
} = require("./last-layer-search.cjs");

// A slice flick should replace an awkward grip change. Only allow short
// RU triggers with a single S/S' pair, or the seven-turn edge cycles.
function sliceOption({ moves, faces }) {
  return (
    faces.length <= 9 &&
    !moves.includes("S2") &&
    (faces.match(/S/g) ?? []).length === 2 &&
    (/S'? R U2?'? R' S'?|S'? R' U2?'? R S'?/.test(moves) || faces === "RUSUSUR")
  );
}

function choose(entries) {
  const ranked = [...entries]
    .sort()
    .map(candidate)
    .sort((a, b) => a.score - b.score);
  const left = ranked.find(
    (c) => c.faces.includes("L") && !c.right && !c.faces.includes("S"),
  );
  const right = ranked.filter(
    (c) => c.right > c.left && !c.faces.includes("S"),
  );
  if (!right.length || !left) throw Error("Missing handed solution");
  const chosen = [right[0]];
  const neutral = ranked.find(
    (c) => !c.left && !c.right && c.faces.includes("M"),
  );
  if (neutral && neutral.score <= right[0].score + 12) chosen.push(neutral);
  const slice = ranked.find((c) => sliceOption(c));
  if (slice && slice.score <= right[0].score + 24) chosen.push(slice);
  for (const c of right) {
    if (
      chosen.length >= 7 ||
      (chosen.length >= 4 && c.score > right[0].score + 22)
    )
      break;
    // Different turns of the same faces and commuting reorderings are
    // poor alternatives. Also skip near copies of an existing sequence.
    const shape = gripPattern(c);
    if (
      chosen.some(
        (other) =>
          gripPattern(other) === shape || similar(c.moves, other.moves),
      )
    )
      continue;
    chosen.push(c);
  }
  if (chosen.length < 4)
    throw Error("Insufficient alternatives: " + JSON.stringify(chosen));
  return [...chosen, left].map((c) => c.moves);
}

function generate() {
  const bySignature = new Map();
  const signatures = new Map();

  function consider(moves) {
    const cube = new Cube().move(Cube.inverse(moves));
    const pll = lastLayerOriented(cube);
    const raw = pll
      ? "P" + cube.cp.slice(0, 4).join("") + cube.ep.slice(0, 4).join("")
      : "O" + cube.co.slice(0, 4).join("") + cube.eo.slice(0, 4).join("");
    if (!signatures.has(raw))
      signatures.set(raw, caseSignature(cube, pll ? "PLL" : "OLL"));
    const signature = signatures.get(raw);
    if (signature === "PLL:0123:0123") return;
    if (!bySignature.has(signature)) bySignature.set(signature, new Set());
    bySignature.get(signature).add(moves);
  }
  for (const [faces, depth] of [
    ["RUF", 8],
    ["RUL", 8],
    ["RUD", 8],
    ["MU", 5],
    ["RUS", 5],
    ["RUr", 6],
    ["RUf", 7],
    ["rUF", 7],
  ]) {
    search(faces, depth, (moves) => {
      // No triples on one axis, or equivalent wide/slice combinations.
      if (/[RLr]{3}|[Rr][Rr]|[UD]{3}/.test(moves.replace(/[2' ]/g, ""))) return;
      if (moves.startsWith("D") && moves.split(" ").at(-1).startsWith("D"))
        return;
      consider(moves);
      if (!faces.includes("L") && faces !== "MU" && faces !== "RUS")
        consider(mirror(moves));
    });
  }
  // A change of grip can turn an awkward PLL into a short R/U/D sequence.
  // Reflecting left/right leaves the x rotation itself unchanged.
  for (const grip of ["x", "x'"])
    search(
      "RUD",
      8,
      (moves) => {
        if (
          !moves.includes("D") ||
          !moves.includes("U") ||
          /[UD]{3}/.test(moves.replace(/[2' ]/g, ""))
        )
          return;
        if (!lastLayerOriented(new Cube().move(moves))) return;
        consider(moves);
        consider(mirror(moves));
      },
      grip,
    );
  for (const [signature, entries] of bySignature)
    bySignature.set(signature, choose(entries));
  return bySignature;
}
module.exports = generate;
