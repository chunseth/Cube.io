// Offline meet-in-the-middle search using only Cubing.io's cube simulator.
const Cube = require("../vendor/cubejs");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

// Corner twists in URF, UFL, ULB, UBR order, with the smallest cyclic
// rotation first. Each family is further grouped by corner permutation.
const families = {
  U: "0021",
  L: "0102",
  T: "0012",
  H: "1212",
  Pi: "1122",
  S: "0222",
  AS: "0111",
};
const {
  search,
  mirror,
  candidate,
  gripPattern,
  turnPath,
  similar,
} = require("./last-layer-search.cjs");
const options = new Map();
function consider(moves) {
  const cube = new Cube().move(Cube.inverse(moves));
  if (cube.co.every((n) => !n)) return;
  const key = signature(cube);
  if (!options.has(key)) options.set(key, new Set());
  options.get(key).add(moves);
}
const {
  AUFS,
  normalizeSetup,
  solutionAlignment,
  zbllSignature: signature,
} = require("./load-domain.cjs")("lastLayer");

// Use one fixed corner layout for all diagrams in a group, leaving only
// edge colors to compare. Pre/post U turns realize the canonical key.
function setupFor(key, moves) {
  const inverse = Cube.inverse(moves);
  for (const pre of AUFS)
    for (const post of AUFS) {
      const setup = [pre, inverse, post].filter(Boolean).join(" ");
      const { co, cp, ep } = new Cube().move(setup);
      if ([co, cp, ep].map((p) => p.slice(0, 4).join("")).join("-") === key)
        return setup;
    }
  throw Error("Cannot align " + key);
}
const reference = require("../content/sources/zbll-grips.json");

function distinct(c, chosen) {
  return !chosen.some(
    (other) =>
      gripPattern(other) === gripPattern(c) || similar(other.moves, c.moves),
  );
}

// Put audited grips first in sheet order. Preserve the order of unrelated
// choices and leave the separate left-hand and slice options alone.
function applyGrips(key, chosen, ranked) {
  const sources = (reference.cases[key] ?? []).map(({ cell, original }) => {
    const [tab, range] = cell.split("!");
    const url =
      reference.url + "#gid=" + reference.tabs[tab] + "&range=" + range;
    // The sheet's initial AUF belongs to its diagram. Finish any open
    // rotation before calculating alignment against our own diagram.
    const moves = normalizeSetup(original.replace(/^\(U[2']?\)\s*/, ""));
    return { source: reference.title, original, url, moves, replaces: [] };
  });
  if (!sources.length) return sources;
  const paths = new Map();
  for (const entry of sources)
    for (const grip of ["", "y", "y2", "y'"])
      paths.set(turnPath(entry.moves, grip), entry);
  const right = new Set();
  for (const { moves } of chosen.slice(0, 4)) {
    const match = paths.get(turnPath(moves));
    if (match && match.moves !== moves) match.replaces.push(moves);
    right.add(match?.moves ?? moves);
  }
  const alternatives = [...right].map(candidate);
  // When two grips collapse to one, refill from the original ranking.
  for (const c of ranked) {
    if (alternatives.length === 4) break;
    if (c.right <= c.left || c.faces.includes("S")) continue;
    if (!distinct(c, alternatives)) continue;
    const match = paths.get(turnPath(c.moves));
    const option = match ? candidate(match.moves) : c;
    if (distinct(option, alternatives)) alternatives.push(option);
  }
  assert.equal(alternatives.length, 4, key);
  const preferred = sources.map((s) => s.moves);
  for (const moves of preferred)
    assert(
      alternatives.some((a) => a.moves === moves),
      key + ": unused grip",
    );
  chosen.splice(
    0,
    4,
    ...preferred.map(candidate),
    ...alternatives.filter((a) => !preferred.includes(a.moves)),
  );
  return sources;
}

function choose(key) {
  const ranked = [...options.get(key)].sort().map(candidate);
  // Give extra weight to short paths alongside the trigger and grip costs.
  const cost = (c) => c.score + 6 * c.faces.length;
  ranked.sort((a, b) => cost(a) - cost(b));
  const left = ranked.find((c) => c.faces.includes("L") && !c.right);
  const chosen = [];
  for (const c of ranked) {
    if (c.right <= c.left || c.faces.includes("S")) continue;
    if (!distinct(c, chosen)) continue;
    chosen.push(c);
    if (chosen.length === 4) break;
  }
  assert.equal(chosen.length, 4, key);
  const slice = ranked.find(
    (c) => c.faces.includes("S") && cost(c) <= cost(chosen[0]) + 22,
  );
  if (slice) chosen.push(slice);
  assert(left, key);
  chosen.push(left);
  const setup = setupFor(key, chosen[0].moves);
  const algorithmSources = applyGrips(key, chosen, ranked);
  const algorithms = chosen.map((c) => c.moves);
  for (const alg of algorithms)
    assert.equal(
      solutionAlignment(setup, alg, "ZBLL")?.restore,
      "",
      key + " " + alg,
    );
  return {
    setup,
    algorithms,
    ...(algorithmSources.length ? { algorithmSources } : {}),
  };
}

async function build() {
  for (const faces of [
    "RUL",
    "RUD",
    "RUF",
    "RUf",
    "rUF",
    "RUS",
    "RUFL",
    "RUFD",
  ]) {
    // Cap the larger four-face searches and the slice alternatives at 12 turns.
    const depth = faces.length === 4 || faces === "RUS" ? 6 : 8;
    search(
      faces,
      depth,
      (moves) => {
        const turns = moves.replace(/[2' ]/g, "");
        if (/[RLr]{3}|[Rr][Rr]|[UD]{3}/.test(turns) || /^D.*D$/.test(turns))
          return;
        if (faces === "RUS") {
          // Two single slice flicks among short RU sequences.
          if (
            turns.length <= 12 &&
            !moves.includes("S2") &&
            (turns.match(/S/g) ?? []).length === 2
          )
            consider(moves);
          return;
        }
        consider(moves);
        if (!faces.includes("L")) consider(mirror(moves));
      },
      "",
      true,
    );
  }
  assert.equal(options.size, 472);
  const keys = [...options.keys()].sort();
  const catalog = Object.entries(families).map(([family, twists]) => {
    const members = keys.filter((k) => k.startsWith(twists));
    assert.equal(members.length, family === "H" ? 40 : 72);
    const permutations = [...new Set(members.map((k) => k.split("-")[1]))];
    const groups = permutations.map((corners, i) => ({
      corners,
      cases: members
        .filter((k) => k.split("-")[1] === corners)
        .map((key, j) => ({
          id: "zbll-" + key,
          name: family + (i + 1) + "." + String(j + 1).padStart(2, "0"),
          ...choose(key),
        })),
    }));
    return { family, groups };
  });
  const { verifyZbll } = await import("./verify-solutions.mjs");
  const report = await verifyZbll(catalog);
  for (const [file, body] of [
    ["zbll.json", catalog],
    ["zbll-verification.json", report],
  ])
    fs.writeFileSync(
      path.join(__dirname, "../content", file),
      JSON.stringify(body, null, 2) + "\n",
    );
  fs.writeFileSync(
    path.join(__dirname, "../content/zbll.html"),
    require("./build-zbll-atlas.cjs")(catalog, report),
  );
  console.log(
    "Verified",
    report.audit.length,
    "cases,",
    report.states,
    "states,",
    report.replays,
    "replays.",
  );
}
build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
