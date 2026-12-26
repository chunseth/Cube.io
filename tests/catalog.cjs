const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Cube = require("../vendor/cubejs");
const cases = require("../content/cases.json");
const jp = require("../content/sources/jperm.json").cases;
const standards = require("../content/sources/cubeskills.json");
const report = require("../content/verification.json");
const {
  AUFS,
  canonicalCube,
  normalizeMoves,
  normalizeSetup,
  f2lSolved,
  lastLayerOriented,
  caseSignature,
  verifySetup,
  algorithmWorks,
  solutionAlignment,
  solutionVariant,
} = require("../.test-build/domain/lastLayer");
const {
  executionSetup,
  identifyCase,
  validateContent,
  recognitionReady,
} = require("../.test-build/domain/content");
const {
  mergeBundledCases,
  restoreCatalog,
} = require("../.test-build/domain/catalog");
const {
  caseFacelets,
  caseDiagramSVG,
} = require("../.test-build/domain/caseDiagram");

test("complete sourced catalog has stable unique identities and usable recognition choices", () => {
  assert.equal(cases.length, 78);
  assert.equal(cases.filter((c) => c.type === "OLL").length, 57);
  assert.equal(cases.filter((c) => c.type === "PLL").length, 21);
  assert.equal(new Set(cases.map((c) => c.signature)).size, 78);
  assert.equal(new Set(cases.map((c) => c.imageId)).size, 78);
  for (const c of cases) {
    assert.notEqual(c.family, "Unassigned");
    assert.equal(c.family, c.type === "PLL" ? c.name : c.family);
    assert.equal(c.sources[0].name, "CubeSkills " + c.type);
    assert.ok(
      c.setups.every((s) =>
        s.kind === "trainer"
          ? s.source === "jperm"
          : c.algorithmSources.some(
              (a) => a.moves === s.derivedFrom && a.source === s.source,
            ),
      ),
    );
    assert.equal(new Set(c.algorithms).size, c.algorithms.length, c.id);
    assert.deepEqual(
      c.algorithms,
      c.algorithmSources.map((s) => s.moves),
    );
    const published = standards[c.id];
    assert.ok(published.length);
    assert.deepEqual(
      c.algorithmSources.slice(0, published.length).map((s) => s.original),
      published,
    );
    for (const [i, entry] of c.algorithmSources.entries()) {
      if (i < published.length) {
        assert.equal(entry.source, "cubeskills");
        assert.equal(entry.url, c.sources[0].url);
        assert.equal(
          entry.moves,
          normalizeMoves(
            published[i].replace(/ \[U[2']?\]$/, "").replace("[R']", "R'"),
          ).replace(/^y[2']? /, ""),
          c.id,
        );
      } else {
        assert.equal(entry.source, "cubing.io");
      }
    }
    assert.ok(
      c.algorithms.some((a) => solutionVariant(a) === "Left-handed"),
      c.id,
    );
    assert.ok(recognitionReady(c, cases));
    assert.equal(c.answers.length, 4);
    assert.equal(new Set(c.answers).size, 4);
    assert.ok(
      c.answers.every((id) =>
        cases.some((other) => other.id === id && other.type === c.type),
      ),
    );
  }
});

test("the J Perm snapshot holds no solutions and generated S options are short R/U sequences with a single pair of slice turns", () => {
  assert.ok(jp.every((c) => !("algorithms" in c)));
  const slices = cases.flatMap((c) =>
    c.algorithmSources
      .filter((s) => s.source === "cubing.io" && s.moves.includes("S"))
      .map((s) => s.moves),
  );
  assert.ok(slices.length > 0 && slices.length <= 10);
  for (const moves of slices) {
    assert.match(moves, /^[RUS2' ]+$/);
    assert.ok(moves.split(" ").length <= 9);
    assert.deepEqual(
      moves
        .split(" ")
        .filter((t) => t.startsWith("S"))
        .sort(),
      ["S", "S'"],
    );
  }
});

test("every trainer scramble and derived setup preserves F2L and matches its label at every AUF", () => {
  let total = 0,
    trainer = 0;
  for (const c of cases) {
    assert.ok(verifySetup(c.setup, c.type, c.signature), c.id);
    for (const setup of c.setups) {
      assert.equal(setup.verification.caseId, c.id);
      assert.equal(setup.verification.signature, c.signature);
      assert.equal(setup.verification.f2l, true);
      for (const auf of AUFS) {
        const state = new Cube().move(setup.moves).move(auf);
        assert.ok(f2lSolved(state), `${c.id} ${setup.id}: F2L`);
        if (c.type === "PLL") assert.ok(lastLayerOriented(state));
        assert.equal(caseSignature(state, c.type), c.signature, setup.id);
      }
      total++;
      if (setup.kind === "trainer") trainer++;
    }
  }
  assert.equal(total, trainer + report.inverseSetups);
  assert.equal(trainer, 4188);
  assert.equal(total, report.setups);
  assert.equal(
    trainer,
    jp.reduce((n, c) => n + c.scrambles.length, 0),
  );
  assert.deepEqual(report.rejected, []);
});

test("all solution algorithms solve their intended stage, including rotations, wide moves and slices", () => {
  for (const c of cases) {
    for (const algorithm of c.algorithms)
      assert.ok(
        algorithmWorks(c.setup, algorithm, c.type),
        `${c.id}: ${algorithm}`,
      );
    const bank = c.setups.filter((s) => s.kind === "trainer");
    for (const setup of [
      bank[0],
      bank[Math.floor(bank.length / 2)],
      bank.at(-1),
    ])
      assert.ok(
        algorithmWorks(setup.moves, c.algorithms[0], c.type),
        `${c.id}: trainer solution`,
      );
  }
  assert.equal(
    cases.reduce((n, c) => n + c.algorithms.length, 0),
    report.algorithms,
  );
});

test("independent exhaustive replay matches the saved audit and the alignments shown in Algorithms", async () => {
  const { verifySolutions } = await import("../scripts/verify-solutions.mjs");
  const checked = await verifySolutions(cases, jp);
  assert.deepEqual(checked, report.independent);
  assert.equal(checked.ollStates, 61920);
  assert.equal(checked.pllStates, 284);
  assert.equal(
    report.generatedAlgorithms + Object.values(standards).flat().length,
    report.algorithms,
  );
  for (const { caseId, results } of checked.audit) {
    const c = cases.find((c) => c.id === caseId);
    for (const { moves, before, after } of results) {
      const alignment = solutionAlignment(c.setup, moves, c.type);
      assert.equal(alignment.before, before, c.id + " " + moves);
      assert.equal(alignment.after, after, c.id + " " + moves);
      const end = new Cube()
        .move(c.setup)
        .move(before)
        .move(moves)
        .move(alignment.restore)
        .move(after);
      assert.ok(f2lSolved(end) && lastLayerOriented(end));
      if (c.type === "PLL") assert.ok(end.isSolved());
    }
  }
});

test("the independent verifier rejects an extra face turn", async () => {
  const { verifySolutions } = await import("../scripts/verify-solutions.mjs");
  const c = cases[0];
  await assert.rejects(
    verifySolutions([{ ...c, algorithms: [c.algorithms[0] + " R"] }], jp),
    /oll-01 failed/,
  );
});

test("scramble identification distinguishes orientation cases, permutation cases, skips and invalid F2L", () => {
  assert.equal(
    identifyCase(
      "U L2 F2 R F' R2 F R D' R2 F2 L2 B2 U L2 U' B2 U' B2 U2 L2",
      "OLL",
    ).id,
    "oll-32",
  );
  assert.equal(
    identifyCase("U F B' L2 F B' U B2 U F2 B2 L2 U' F2 D R2 D' F2 L2", "PLL")
      .id,
    "pll-f",
  );
  assert.equal(identifyCase("R", "OLL"), null);
  assert.equal(identifyCase("bad moves", "PLL"), null);
  assert.equal(identifyCase("U", "PLL"), null);
  assert.equal(identifyCase("", "OLL"), null);
  for (const c of cases) assert.equal(identifyCase(c.setup, c.type).id, c.id);
});

test("training draws from alternative verified setups and avoids exact immediate repetition", () => {
  for (const c of [cases[0], cases[56], cases.find((c) => c.id === "pll-ga")]) {
    let previous = "";
    const seen = new Set();
    for (let n = 0; n < 24; n++) {
      const next = executionSetup(c, previous);
      assert.notEqual(next, previous);
      assert.ok(verifySetup(next, c.type, c.signature));
      seen.add(next);
      previous = next;
    }
    assert.ok(seen.size > 4);
  }
  assert.throws(
    () => executionSetup({ ...cases[0], setup: "R", setups: [] }),
    /verified setup/,
  );
});

test("content import rejects mislabeled or destructive setups and forged verification data", () => {
  const edit = (change) => ({
    version: 1,
    cases: cases.map((c, i) => (i === 0 ? { ...c, ...change } : c)),
  });
  assert.throws(
    () => validateContent(edit({ setup: "R" }), cases),
    /preserve F2L/,
  );
  assert.throws(
    () => validateContent(edit({ setup: cases[1].setup }), cases),
    /produce this OLL/,
  );
  assert.throws(
    () => validateContent(edit({ algorithms: ["R"] }), cases),
    /algorithm does not solve/,
  );
  assert.throws(
    () =>
      validateContent(
        edit({ setups: [{ ...cases[0].setups[0], moves: cases[1].setup }] }),
        cases,
      ),
    /mislabeled alternative/,
  );
  const changed = validateContent(
    edit({
      signature: "fake",
      imageId: "fake",
      setups: [
        {
          ...cases[0].setups[0],
          verification: { f2l: false, caseId: "fake", signature: "fake" },
        },
      ],
    }),
    cases,
  )[0];
  assert.equal(changed.signature, cases[0].signature);
  assert.equal(changed.imageId, cases[0].imageId);
  assert.deepEqual(
    changed.setups[0].verification,
    cases[0].setups[0].verification,
  );
  assert.equal(validateContent({ version: 1, cases }, cases).length, 78);
});

test("E Perm belongs to full PLL and older catalogs receive the preset correction once", () => {
  const e = cases.find((c) => c.id === "pll-e");
  assert.equal(e.type, "PLL");
  assert.equal(e.twoLook, false);
  const legacy = { ...e, twoLook: true };
  delete legacy.twoLookVersion;
  const restored = mergeBundledCases([legacy]).find((c) => c.id === e.id);
  assert.equal(restored.twoLook, false);
  const edited = { ...restored, twoLook: true };
  assert.equal(
    mergeBundledCases([edited]).find((c) => c.id === e.id).twoLook,
    true,
  );
});

test("existing installs receive content while preserving authored cases and all user metadata", () => {
  const old = cases.map((c) => ({
    id: c.id,
    type: c.type,
    number: c.number,
    name: c.name,
    family: c.type === "OLL" ? "Unassigned" : "PLL",
    twoLook: c.twoLook,
    algorithms: [],
    setup: "",
    answers: [],
  }));
  old[0] = {
    ...old[0],
    name: "My first case",
    family: "My shapes",
    setup: cases[0].setups[1].moves,
    algorithms: [cases[0].algorithms.at(-1)],
    answers: cases[0].answers,
  };
  const merged = mergeBundledCases(old);
  assert.equal(merged[0].name, "My first case");
  assert.equal(merged[0].family, "My shapes");
  assert.equal(merged[0].setup, old[0].setup);
  assert.equal(merged[1].family, cases[1].family);
  assert.ok(
    merged.every((c) => c.setup && c.algorithms.length && c.setups.length),
  );
  assert.deepEqual(mergeBundledCases(merged), merged);
});

test("78 vector diagrams expose exactly 21 unique stickers with correct unfolded side ordering", () => {
  assert.equal(new Set(caseFacelets.map((s) => s.index)).size, 21);
  assert.deepEqual(
    caseFacelets.slice(9).map((s) => s.index),
    [47, 46, 45, 36, 37, 38, 11, 10, 9, 18, 19, 20],
  );
  for (const c of cases) {
    const file = path.join(__dirname, "../content/images", c.imageId + ".svg");
    const expected = caseDiagramSVG(
      canonicalCube(c.setup).asString(),
      c.type === "OLL",
      c.imageId,
    );
    assert.equal(fs.readFileSync(file, "utf8").trim(), expected);
    assert.equal((expected.match(/data-facelet=/g) || []).length, 21);
    assert.equal(expected.includes("<text"), false);
  }
});

test("published notation is normalized without dropping unsupported syntax", () => {
  assert.equal(normalizeMoves("(Rw U2') R3 R3' r’"), "r U2 R' R r'");
  assert.throws(() => normalizeMoves("R Q"), /Unsupported move/);
  assert.ok(f2lSolved(new Cube().move(normalizeSetup("x y z"))));
});

test("upgrades and imports retire old attributed content without losing authored moves or shared solutions", () => {
  const base = cases[0];
  const retired = "speedcubedb",
    url = "https://example.org/legacy";
  const obsolete = "U " + base.algorithms[0];
  const authored = "U2 " + base.algorithms[1];
  const shared = base.algorithms[2];
  const old = {
    ...base,
    setup: base.setups[1].moves,
    setups: [
      { ...base.setups[1], source: retired, url, kind: "published" },
      {
        ...base.setups[2],
        source: retired,
        url,
        kind: "inverse",
        derivedFrom: obsolete,
      },
    ],
    sources: [{ name: retired, url }],
    algorithms: [obsolete, authored, shared],
    algorithmSources: [obsolete, shared].map((moves) => ({
      moves,
      original: moves,
      source: retired,
      url,
    })),
  };
  const saved = [old, ...cases.slice(1)];
  const restored = restoreCatalog({
    cases: saved,
    selected: { [old.id]: [obsolete, shared, authored, "mine"] },
    custom: { [old.id]: ["mine"] },
  });
  assert.deepEqual(restored.selected[old.id], [shared, authored, "mine"]);
  for (const c of [
    restored.cases[0],
    validateContent({ version: 1, cases: saved }, cases)[0],
  ]) {
    assert.equal(c.setup, base.setup);
    assert.deepEqual(c.algorithms, [...base.algorithms, authored]);
    assert.equal(JSON.stringify(c).includes(retired), false);
    assert.deepEqual(c.setups, base.setups);
  }
});

test("legacy generated and third-party solutions cannot reappear on restore or import", () => {
  const base = cases[1];
  const extra = ["U " + base.algorithms[0], "U2 " + base.algorithms[1]];
  const algorithmSources = extra.map((moves, i) => ({
    source: i ? "jperm" : "cubeio",
    moves,
    original: moves,
    ...(i ? { url: "https://example.org/legacy" } : {}),
  }));
  const setups = algorithmSources.map(({ source, moves, url }, i) => ({
    ...base.setups[0],
    id: "legacy-" + i,
    source,
    url,
    kind: "inverse",
    moves: Cube.inverse(moves),
    derivedFrom: moves,
  }));
  const legacy = {
    ...base,
    algorithms: extra,
    algorithmSources,
    setups,
    setup: setups[0].moves,
  };
  const saved = cases.map((c) => (c.id === base.id ? legacy : c));
  for (const item of [
    mergeBundledCases(saved)[1],
    validateContent({ version: 1, cases: saved }, cases)[1],
  ]) {
    assert.deepEqual(item.algorithms, base.algorithms);
    assert.deepEqual(item.algorithmSources, base.algorithmSources);
    assert.deepEqual(item.setups, base.setups);
    assert.equal(item.setup, base.setup);
  }
});

test("previous defaults migrate without replacing authored setups", () => {
  const base = cases.find((c) => c.id === "oll-16");
  const moves = "U " + base.algorithms[0];
  const old = {
    ...base,
    sources: [],
    solutionVersion: undefined,
    algorithms: [moves],
    algorithmSources: [{ source: "cubing.io", moves, original: moves }],
    setup: Cube.inverse(moves),
    setups: [
      {
        ...base.setups[0],
        id: "old-generated",
        kind: "inverse",
        source: "cubing.io",
        url: undefined,
        moves: Cube.inverse(moves),
        derivedFrom: moves,
      },
    ],
  };
  const saved = cases.map((c) => (c.id === base.id ? old : c));
  for (const catalog of [
    mergeBundledCases(saved),
    validateContent({ version: 1, cases: saved }, cases),
  ]) {
    assert.deepEqual(
      catalog.find((c) => c.id === base.id),
      base,
    );
  }
  old.setup = base.setups[1].moves;
  assert.equal(
    mergeBundledCases(saved).find((c) => c.id === base.id).setup,
    old.setup,
  );
});

test("Aa uses the CubeSkills grip with the original AUF and redirects saved choices", () => {
  const c = cases.find((c) => c.id === "pll-aa");
  const old = "x' R' D R' U2 R D' R' U2 R2 x";
  const standard = "x R' U R' D2 R U' R' D2 R2 x'";
  assert.equal(c.algorithms[0], standard);
  assert.ok(!c.algorithms.includes(old));
  assert.deepEqual(solutionAlignment(c.setup, standard, "PLL"), {
    before: "U'",
    after: "U",
    restore: "",
  });
  const saved = { cases, selected: { [c.id]: [old, standard] }, custom: {} };
  assert.deepEqual(restoreCatalog(saved).selected[c.id], [standard]);
  assert.deepEqual(
    restoreCatalog({ ...saved, custom: { [c.id]: [old] } }).selected[c.id],
    [old, standard],
  );
});

test("replacement grips follow the same layer turns even when the diagram needs a U adjustment", () => {
  function steps(moves, grip = "") {
    const states = [];
    let prefix = grip;
    for (const move of moves.split(" ")) {
      prefix += " " + move;
      if (!/^[xyz]/.test(move)) states.push(canonicalCube(prefix).asString());
    }
    return states.join("|");
  }
  for (const c of cases) {
    for (const { moves, replaces } of c.algorithmSources) {
      for (const old of replaces ?? []) {
        assert.ok(!c.algorithms.includes(old), c.id);
        const original = steps(old);
        assert.ok(
          ["", "y", "y2", "y'"].some((grip) => steps(moves, grip) === original),
          c.id + " " + old,
        );
      }
    }
  }
  const oll = cases.find((c) => c.id === "oll-13");
  assert.ok(!oll.algorithms.includes("r U' r' U' r U r' F' U F"));
  assert.equal(oll.algorithms[0], "r U' r' U' r U r' y' R' U R");
  const ua = cases.find((c) => c.id === "pll-ua");
  assert.ok(ua.algorithms.includes("R2 U' S' U2 S U' R2"));
});
