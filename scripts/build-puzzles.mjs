import { build } from "esbuild";
import { openSync } from "fontkit";
import { CUBING_ICONS_CODEPOINTS } from "@cubing/icons/js";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = "generated";
mkdirSync(out, { recursive: true });
const write = (name, value) =>
  writeFileSync(out + "/" + name + ".json", JSON.stringify(value));
const font = openSync(
  fileURLToPath(import.meta.resolve("@cubing/icons")).replace(/css$/, "woff2"),
);
const icons = {};
for (const [key, code] of Object.entries(CUBING_ICONS_CODEPOINTS)) {
  if (!key.startsWith("event-")) continue;
  const glyph = font.glyphForCodePoint(Number(code));
  const { minX, minY, maxX, maxY } = glyph.bbox;
  icons[key.slice(6)] = {
    path: glyph.path.toSVG(),
    box: [minX, -maxY, maxX - minX, maxY - minY].join(" "),
  };
}
write("eventIcons", icons);
write("puzzleCredits", {
  text: [
    "Practice scrambles and diagrams use cubing.js 0.66.1 (MPL 2.0).",
    "Source code: https://github.com/cubing/cubing.js/tree/v0.66.1",
    "License: https://mozilla.org/MPL/2.0/",
    "Event symbols from @cubing/icons (MIT).",
    readFileSync("node_modules/@cubing/icons/LICENSE", "utf8"),
  ].join("\n\n"),
});

// Hermes lacks the browser Worker and WebAssembly APIs used by cubing.js.
// Bundle the worker and its lazy puzzle tables into the app for offline use.
async function bundle(entry, options = {}) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "iife",
    target: "safari16",
    minify: true,
    define: { "import.meta.url": "location.href" },
    ...options,
  });
  return result.outputFiles[0].text;
}
const worker = await bundle(
  fileURLToPath(
    new URL(
      "../chunks/search-worker-entry.js",
      import.meta.resolve("cubing/scramble"),
    ),
  ),
);
const page = await bundle("scripts/puzzle-page.mjs", {
  define: {
    "import.meta.resolve": "resolveWorker",
    "import.meta.url": "location.href",
  },
  banner: {
    js:
      "const resolveWorker = () => URL.createObjectURL(new Blob([" +
      JSON.stringify(worker) +
      '], {type:"text/javascript"}));',
  },
});
write("puzzlePage", {
  html:
    '<!doctype html><meta name="viewport" content="width=device-width"><script>' +
    page.replace(/<\/script/gi, "<\\/script") +
    "</script>",
});
