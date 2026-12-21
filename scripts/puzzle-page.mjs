import { practiceScramble } from "./scramble-filter.mjs";
import { puzzles, eventInfo } from "cubing/puzzles";

// Color cubing.js's facelets from its own oriented piece mapping. Rasterizing
// once preserves SVG use/defs and avoids hundreds of native views per frame.
async function diagram(event, moves, bright) {
  const puzzle = puzzles[eventInfo(event).puzzleID];
  const [model, template] = await Promise.all([puzzle.kpuzzle(), puzzle.svg()]);
  const state = model.defaultPattern().applyAlg(moves);
  const doc = new DOMParser().parseFromString(template, "image/svg+xml");
  const svg = doc.documentElement;
  const fills = new Map(
    Array.from(svg.querySelectorAll("[id]"), (el) => [el.id, el.style.fill]),
  );
  for (const { orbitName, numOrientations } of model.definition.orbits) {
    const orbit = state.patternData[orbitName];
    orbit.pieces.forEach((piece, index) => {
      for (let side = 0; side < numOrientations; side++) {
        const target = doc.getElementById(
          orbitName + "-l" + index + "-o" + side,
        );
        const originalSide =
          (side + numOrientations - orbit.orientation[index]) % numOrientations;
        const fill = fills.get(orbitName + "-l" + piece + "-o" + originalSide);
        if (target && fill) target.style.fill = fill;
      }
    });
  }
  const canvas = document.createElement("canvas");
  const { width, height } = svg.viewBox.baseVal;
  const scale = 1100 / Math.max(width, height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  svg.setAttribute("width", String(canvas.width));
  svg.setAttribute("height", String(canvas.height));
  const img = new Image();
  img.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  // Keep all twelve Megaminx colors distinct even in vivid mode.
  if (!bright) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * 0.74 + 40;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  return canvas.toDataURL();
}
function send(data) {
  if (window.ReactNativeWebView)
    window.ReactNativeWebView.postMessage(JSON.stringify(data));
  else parent.postMessage(data, "*");
}
window.addEventListener("message", async ({ data, source }) => {
  if (!window.ReactNativeWebView && source !== parent) return;
  const { id, event, moves, bright } =
    typeof data === "string" ? JSON.parse(data) : data;
  try {
    const value = moves
      ? await diagram(event, moves, bright)
      : await practiceScramble(event);
    send({ id, value });
  } catch (error) {
    send({ id, error: String(error) });
  }
});
send({ ready: true });
