const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Cube = require("../vendor/cubejs");
const {
  normalizeMoves,
  normalizeSetup,
  canonicalCube,
  caseSignature,
  algorithmWorks,
  solutionVariant,
} = require("./load-domain.cjs")("lastLayer");
const root = path.join(__dirname, "..");
const jpermDocument = require("../content/sources/jperm.json");
const jperm = jpermDocument.cases;
const { turnPath } = require("./last-layer-search.cjs");
const cubeSkills = require("../content/sources/cubeskills.json");
const { buildOllQuizzes } = require("./load-domain.cjs")("ollRecognition");
const { buildPllQuizzes } = require("./load-domain.cjs")("pllRecognition");

// A leading y only selects a starting angle. Compute AUFs from the app's
// diagram, keeping execution rotations and Na's in-grip [R'] before z'.
function standardSolution(original, url) {
  const printed = normalizeMoves(
    original.replace(/ \[U[2']?\]$/, "").replace("[R']", "R'"),
  );
  const moves = printed.replace(/^y[2']? /, "");
  return {
    moves,
    original,
    source: "cubeskills",
    url,
    ...(moves !== printed ? { replaces: [printed] } : {}),
  };
}

function selectSolutions(local, standards) {
  const paths = new Map();
  for (const entry of standards) {
    for (const grip of ["", "y", "y2", "y'"]) {
      const key = solutionVariant(entry.moves) + turnPath(entry.moves, grip);
      if (!paths.has(key)) paths.set(key, entry);
    }
  }
  const chosen = [...standards];
  for (const moves of local) {
    if (standards.some((s) => s.moves === moves)) continue;
    // Preserve dedicated left-hand and slice choices as distinct options.
    const match = paths.get(solutionVariant(moves) + turnPath(moves));
    if (match) (match.replaces ??= []).push(moves);
    else chosen.push({ moves, original: moves, source: "cubing.io" });
  }
  return chosen;
}

async function build() {
  const { verifySolutions } = await import("./verify-solutions.mjs");
  const generated = require("./generate-solutions.cjs")();
  const plls = jperm
    .filter((j) => j.type === "PLL")
    .map((j) => j.name)
    .sort();
  const catalog = jperm
    .map((jp) => {
      const type = jp.type;
      const number =
        type === "OLL" ? Number(jp.name) : plls.indexOf(jp.name) + 1;
      const id =
        type === "OLL"
          ? "oll-" + String(number).padStart(2, "0")
          : "pll-" + jp.name.toLowerCase();
      const twoLook =
        type === "OLL"
          ? number >= 21 && number <= 27
          : ["Aa", "Ab", "H", "Ua", "Ub", "Z"].includes(jp.name);
      const jpUrl = `https://jperm.net/algs/${type.toLowerCase()}`;
      // Name the independently generated states using trainer scrambles.
      const signature = caseSignature(canonicalCube(jp.scrambles[0]), type);
      const local = generated.get(signature);
      if (!local || local.length < 5 || local.length > 8)
        throw new Error(id + ": incomplete solution search " + local?.length);
      const url = `https://www.cubeskills.com/uploads/pdf/tutorials/${type.toLowerCase()}-algorithms.pdf`;
      const standards = cubeSkills[id].map((s) => standardSolution(s, url));
      // Preserve the original diagram even when its solution changes grip.
      const setup = Cube.inverse(local[0]);
      const algorithms = [],
        algorithmSources = [],
        setups = [];
      const addSetup = (moves, source, kind, url, derivedFrom) => {
        const normalized = normalizeSetup(moves);
        const actual = caseSignature(canonicalCube(normalized), type);
        if (actual !== signature)
          throw new Error(`Expected ${signature}; got ${actual}`);
        if (
          setups.some(
            (s) =>
              s.moves === normalized && s.source === source && s.kind === kind,
          )
        )
          return;
        const setupId =
          id +
          "-" +
          crypto
            .createHash("sha256")
            .update([source, kind, normalized].join(":"))
            .digest("hex")
            .slice(0, 12);
        setups.push({
          id: setupId,
          moves: normalized,
          ...(normalized !== moves ? { original: moves } : {}),
          source,
          url,
          kind,
          ...(derivedFrom ? { derivedFrom } : {}),
          verification: { f2l: true, caseId: id, signature },
        });
      };
      for (const moves of jp.scrambles)
        addSetup(moves, "jperm", "trainer", jpUrl);
      for (const entry of selectSolutions(local, standards)) {
        const { moves, source, url } = entry;
        if (
          moves !== normalizeMoves(moves) ||
          !algorithmWorks(jp.scrambles[0], moves, type)
        )
          throw new Error(id + " failed solution check: " + moves);
        algorithms.push(moves);
        algorithmSources.push(entry);
        addSetup(
          Cube.inverse(normalizeSetup(moves)),
          source,
          "inverse",
          url,
          moves,
        );
      }
      if (!algorithms.length || !setups.some((s) => s.kind === "trainer"))
        throw new Error("Incomplete case " + id);
      return {
        id,
        type,
        number,
        name: type === "OLL" ? `OLL ${number}` : `${jp.name} Perm`,
        family: type === "OLL" ? jp.group : `${jp.name} Perm`,
        twoLook,
        ...(id === "pll-e" ? { twoLookVersion: 1 } : {}),
        solutionVersion: 2,
        algorithms,
        setup,
        answers: [],
        imageId: `cubingio-${id}-v1`,
        signature,
        sources: [{ name: "CubeSkills " + type, url }],
        algorithmSources,
        setups,
      };
    })
    .sort((a, b) =>
      a.type === b.type ? a.number - b.number : a.type.localeCompare(b.type),
    );
  if (new Set(catalog.map((c) => c.signature)).size !== 78)
    throw new Error("Case signatures are not unique.");
  // Fail before writing any catalog artifacts if either simulator disagrees.
  const independent = await verifySolutions(catalog, jperm);
  // Same-shape distractors first, then the nearest orientation/permutation patterns.
  for (const c of catalog) {
    const nearest = catalog
      .filter((x) => x.type === c.type && x.id !== c.id)
      .sort((a, b) => {
        const distance = (x) =>
          (x.family === c.family ? 0 : 20) +
          [...x.signature].reduce(
            (n, char, i) => n + (char !== c.signature[i] ? 1 : 0),
            0,
          );
        return distance(a) - distance(b) || a.number - b.number;
      });
    c.answers = [c.id, ...nearest.slice(0, 3).map((x) => x.id)];
  }
  const ollQuizzes = buildOllQuizzes(catalog);
  for (const quiz of ollQuizzes)
    catalog.find((c) => c.id === quiz.caseId).answers = quiz.views[0].answerIds;
  fs.writeFileSync(
    path.join(root, "content/oll-recognition.json"),
    JSON.stringify({ version: 1, cases: ollQuizzes }, null, 2) + "\n",
  );
  const pllQuizzes = buildPllQuizzes(catalog);
  for (const quiz of pllQuizzes)
    catalog.find((c) => c.id === quiz.caseId).answers = quiz.views[0].answerIds;
  fs.writeFileSync(
    path.join(root, "content/pll-similarity.json"),
    JSON.stringify({ version: 1, cases: pllQuizzes }, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(root, "content/pll-recognition.json"),
    JSON.stringify(
      {
        version: 1,
        cases: pllQuizzes.map((q) => ({
          ...q,
          views: q.views.map(({ rankedCandidates, ...view }) => view),
        })),
      },
      null,
      2,
    ) + "\n",
  );
  const report = {
    version: 2,
    trainerSnapshot: jpermDocument.retrieved,
    cases: catalog.length,
    oll: 57,
    pll: 21,
    algorithms: catalog.reduce((n, c) => n + c.algorithms.length, 0),
    setups: catalog.reduce((n, c) => n + c.setups.length, 0),
    trainerScrambles: catalog.reduce(
      (n, c) => n + c.setups.filter((s) => s.kind === "trainer").length,
      0,
    ),
    generatedAlgorithms: catalog.reduce(
      (n, c) =>
        n + c.algorithmSources.filter((s) => s.source === "cubing.io").length,
      0,
    ),
    inverseSetups: catalog.reduce(
      (n, c) => n + c.setups.filter((s) => s.kind === "inverse").length,
      0,
    ),
    rejected: [],
    independent,
  };
  fs.writeFileSync(
    path.join(root, "content/cases.json"),
    JSON.stringify(catalog, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(root, "content/verification.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    "Verified",
    report.algorithms,
    "algorithms across",
    independent.replays,
    "case-state pairs.",
  );
}
build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
