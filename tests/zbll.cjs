const { test } = require("node:test");
const assert = require("node:assert/strict");
const Cube = require("../vendor/cubejs");
const {
  AUFS,
  f2lSolved,
  caseSignature,
  normalizeMoves,
  normalizeSetup,
  canonicalCube,
  solutionAlignment,
  solutionVariant,
} = require("../.test-build/domain/lastLayer");
const catalog = require("../content/zbll.json");
const audit = require("../content/zbll-verification.json");
const {
  candidate,
  gripPattern,
  similar,
} = require("../scripts/last-layer-search.cjs");
const oll = require("../content/cases.json");
const families = { U: 23, L: 25, T: 24, H: 21, Pi: 22, S: 27, AS: 26 };

test("ZBLL families, identities, setup positions and solutions agree", () => {
  assert.deepEqual(
    catalog.map((f) => f.family),
    Object.keys(families),
  );
  const names = new Set();
  const ids = new Set();
  for (const { family, groups } of catalog) {
    const orientation = oll.find(
      (c) => c.id === "oll-" + families[family],
    ).signature;
    assert.equal(groups.length, family === "H" ? 4 : 6);
    assert.equal(new Set(groups.map((g) => g.corners)).size, groups.length);
    assert.equal(
      groups.flatMap((g) => g.cases).length,
      family === "H" ? 40 : 72,
    );
    for (const { corners, cases } of groups) {
      for (const c of cases) {
        ids.add(c.id);
        names.add(c.name);
        const state = new Cube().move(c.setup);
        assert.ok(f2lSolved(state) && state.eo.every((n) => n === 0), c.id);
        assert.equal(caseSignature(state, "OLL"), orientation, c.id);
        const record = audit.audit.find((r) => r.caseId === c.id);
        assert.ok(c.algorithms.length === 5 || c.algorithms.length === 6);
        assert.deepEqual(
          record.results.map((r) => r.moves),
          c.algorithms,
        );
        const ranked = c.algorithms.map(candidate);
        assert.equal(new Set(ranked.map(gripPattern)).size, ranked.length);
        for (const [i, alg] of c.algorithms.entries()) {
          assert.equal(normalizeMoves(alg), alg);
          const entry = ranked[i];
          // A reference may close its rotated grip with a final x or z.
          const reference = c.algorithmSources?.find((s) => s.moves === alg);
          assert.ok(
            (reference ? entry.faces.replace(/[xyz]/g, "") : entry.faces)
              .length <= 16,
          );
          if (i < 4)
            assert.ok(entry.right > entry.left && !entry.faces.includes("S"));
          else if (i === ranked.length - 1)
            assert.equal(solutionVariant(alg), "Left-handed");
          else {
            assert.equal(solutionVariant(alg), "S slice");
            assert.ok(entry.faces.length <= 12);
            assert.equal(alg.split(" ").filter((t) => t === "S").length, 1);
            assert.equal(alg.split(" ").filter((t) => t === "S'").length, 1);
          }
          for (const other of c.algorithms.slice(0, i))
            assert.ok(!similar(other, alg), c.id);
          const { before, after } = record.results[i];
          assert.deepEqual(
            solutionAlignment(c.setup, alg, "ZBLL"),
            { before, after, restore: "" },
            c.id,
          );
          assert.ok(
            state.clone().move(before).move(alg).move(after).isSolved(),
            c.id,
          );
        }
        // Recompute the representative using actual U turns on both sides.
        const keys = [];
        for (const before of AUFS)
          for (const after of AUFS) {
            const cube = new Cube().move(before).multiply(state).move(after);
            keys.push(
              [cube.co, cube.cp, cube.ep]
                .map((p) => p.slice(0, 4).join(""))
                .join("-"),
            );
          }
        const diagram = keys[0];
        const key = keys.sort()[0];
        assert.equal(diagram, key);
        assert.equal(c.id, "zbll-" + key);
        assert.equal(corners, key.split("-")[1]);
      }
    }
  }
  assert.equal(ids.size, 472);
  assert.equal(names.size, 472);
});

test("every non-PLL edge-oriented last layer belongs to exactly one ZBLL case", () => {
  const owners = new Map();
  for (const { groups } of catalog)
    for (const { cases } of groups)
      for (const { setup, id } of cases) {
        for (const before of AUFS)
          for (const after of AUFS) {
            const state = new Cube()
              .move(before)
              .move(setup)
              .move(after)
              .asString();
            if (owners.has(state)) assert.equal(owners.get(state), id);
            owners.set(state, id);
          }
      }
  // 26 nonzero legal corner twists, 24 corner permutations and
  // 12 edge permutations with matching parity. H has symmetric views.
  assert.equal(owners.size, 26 * 24 * 12);
});

test("KPuzzle reproduces all ZBLL replays and rejects a damaged solution", async () => {
  const { verifyZbll } = await import("../scripts/verify-solutions.mjs");
  assert.deepEqual(await verifyZbll(catalog), audit);
  const damaged = structuredClone(catalog);
  damaged[0].groups[0].cases[0].algorithms[0] = "R";
  await assert.rejects(verifyZbll(damaged), /failed: R on/);
});

test("corner groups share all visible stickers with edge colors hidden", () => {
  const { caseDiagramSVG } = require("../.test-build/domain/caseDiagram");
  const diagrams = new Set();
  for (const f of catalog)
    for (const g of f.groups) {
      const states = g.cases.map((c) => new Cube().move(c.setup).asString());
      const corners = new Set(
        states.map((s) => caseDiagramSVG(s, false, "group", true)),
      );
      assert.equal(corners.size, 1);
      diagrams.add([...corners][0]);
      assert.equal(
        new Set(states.map((s) => caseDiagramSVG(s, false))).size,
        states.length,
      );
    }
  assert.equal(diagrams.size, 40);
});

test("the offline ZBLL atlas matches the audited app catalog", () => {
  const fs = require("node:fs");
  const atlas = require("../scripts/build-zbll-atlas.cjs")(catalog, audit);
  assert.equal(
    fs.readFileSync(require.resolve("../content/zbll.html"), "utf8"),
    atlas,
  );
});

test("preferred ZBLL grips lead their cases and match the replaced turns in a fixed frame", () => {
  const sheet = require("../content/sources/zbll-grips.json");
  const all = catalog.flatMap((f) => f.groups.flatMap((g) => g.cases));
  const path = (alg, grip = "") => {
    let prefix = grip;
    const states = [];
    for (const move of alg.split(" ")) {
      prefix += " " + move;
      if (!/^[xyz]/.test(move)) states.push(canonicalCube(prefix).asString());
    }
    return states.join("|");
  };
  let replaced = 0;
  for (const [key, refs] of Object.entries(sheet.cases)) {
    const c = all.find((c) => c.id === "zbll-" + key);
    assert.deepEqual(
      c.algorithms.slice(0, refs.length),
      refs.map((s) => normalizeSetup(s.original.replace(/^\(U[2']?\)\s*/, ""))),
      c.name,
    );
    for (const [i, ref] of refs.entries()) {
      const s = c.algorithmSources[i];
      const [tab, cell] = ref.cell.split("!");
      assert.equal(
        s.url,
        sheet.url + "#gid=" + sheet.tabs[tab] + "&range=" + cell,
      );
      assert.equal(s.moves, c.algorithms[i]);
      for (const m of s.replaces) {
        assert.ok(!c.algorithms.includes(m));
        assert.ok(
          ["", "y", "y2", "y'"].some((grip) => path(s.moves, grip) === path(m)),
          c.name,
        );
        replaced++;
      }
    }
  }
  assert.equal(Object.keys(sheet.cases).length, 76);
  assert.equal(replaced, 82);
});
