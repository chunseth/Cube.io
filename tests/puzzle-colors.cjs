const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("../scripts/load-domain.cjs");
const { cubePalette, stickerOutline, themeDiagram } = load("puzzleColors");
const { events, trainer } = load("events");

test("3×3 keeps the original palette and the trainers' yellow-up orientation", () => {
  assert.deepEqual(cubePalette(true), {
    U: "#fbfbf4",
    R: "#d96568",
    F: "#61a88b",
    D: "#f4d45b",
    L: "#e7a75f",
    B: "#709fc4",
  });
  assert.deepEqual(cubePalette(true, true), {
    U: "#ffffff",
    R: "#ff2437",
    F: "#00ed70",
    D: "#ffeb00",
    L: "#ff8300",
    B: "#1684ff",
  });
  for (const bright of [false, true]) {
    const { U, R, F, D, L, B } = cubePalette(true, bright);
    assert.deepEqual(cubePalette(false, bright), {
      U: D,
      R: L,
      F,
      D: U,
      L: R,
      B,
    });
  }
});

for (const bright of [false, true]) {
  test(`all puzzle templates use the ${bright ? "bright" : "standard"} 3×3 colors`, async () => {
    const { puzzles, eventInfo } = await import("cubing/puzzles");
    const palette = cubePalette(true, bright);
    for (const event of Object.keys(events)) {
      if (trainer(event)) continue;
      const source = await puzzles[eventInfo(event).puzzleID].svg();
      const svg = themeDiagram(source, bright);
      const fills = (s) =>
        new Set(
          Array.from(s.matchAll(/style="fill:\s*([^";\s]+)/g), (m) => m[1]),
        );
      const colors = fills(svg);
      if (event === "sq1") {
        const gaps = svg.match(/id="WEDGES-[^"]+" style="fill: none"/g);
        assert.equal(gaps?.length, 40, "Square-1 gaps stay transparent");
        assert.equal(colors.size, 7, "six sticker colors and transparent gaps");
      }
      assert.ok(svg.includes(stickerOutline), event);
      assert.equal(
        colors.size,
        fills(source).size,
        event + " keeps distinct colors",
      );
      const faces =
        event === "pyram" ? "RFDB" : event === "clock" ? "URDLB" : "URFDLB";
      for (const face of faces) {
        assert.ok(
          colors.has(palette[face]),
          event + " missing " + palette[face],
        );
      }
      if (event === "clock")
        assert.ok(colors.has("#0000"), "hidden hands stay transparent");
    }
  });
}
