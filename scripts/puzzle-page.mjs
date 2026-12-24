import { themeDiagram } from "../domain/puzzleColors.ts";
import { practiceScramble } from "./scramble-filter.mjs";
import { puzzles, eventInfo } from "cubing/puzzles";

// The templates use different viewBox units. Keep sticker boundaries visible
// when the timer scales the whole diagram down to a few hundred pixels.
function outlineStickers(svg) {
  const rect = svg.querySelector("#sticker rect");
  if (rect) {
    rect.setAttribute("rx", "0.06");
    rect.setAttribute("stroke-width", "0.1");
  }
  svg.querySelectorAll("#stickerA path, #stickerV path").forEach((triangle) => {
    triangle.setAttribute("stroke-width", "0.1");
  });
  const style = svg.querySelector("style");
  if (style && svg.querySelector(".sticker")) {
    style.textContent +=
      ".sticker { stroke-width: 2.6px; stroke-linejoin: round; }";
  }
}

// The slice guides span the largest possible outline. Mask them against
// the remaining stickers so they end at the current layer boundaries.
function trimSquareOneGuides(svg) {
  const layers = svg.querySelector("#sq1-fancy");
  const guides = layers?.querySelector("#DIAGONALS");
  if (!guides) return;
  layers.setAttribute("stroke-width", "1");
  const element = (tag) =>
    svg.ownerDocument.createElementNS(svg.namespaceURI, tag);
  const mask = element("mask");
  mask.id = "slice-mask";
  mask.style.maskType = "alpha";
  const shape = element("use");
  shape.setAttribute("href", "#sq1-fancy");
  mask.append(shape);
  const overlay = element("g");
  overlay.setAttribute("mask", "url(#slice-mask)");
  overlay.append(guides);
  svg.append(mask, overlay);
}

// Color cubing.js's facelets from its own oriented piece mapping. Rasterizing
// once preserves SVG use/defs and avoids hundreds of native views per frame.
async function diagram(event, moves, bright) {
  const puzzle = puzzles[eventInfo(event).puzzleID];
  const [model, template] = await Promise.all([puzzle.kpuzzle(), puzzle.svg()]);
  const state = model.defaultPattern().applyAlg(moves);
  const doc = new DOMParser().parseFromString(
    themeDiagram(template, bright),
    "image/svg+xml",
  );
  const svg = doc.documentElement;
  // The unfolded net already shows all six faces. The template's extra
  // side hints around U are static copies, not stickers in the scramble.
  svg.querySelectorAll(".hint-facelet").forEach((hint) => hint.remove());
  outlineStickers(svg);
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
        if (!target || !fill) continue;
        // The gaps move with the Square-1 pieces. Remove their outlines
        // as well as their fill once we know the scrambled layer shape.
        if (event === "sq1" && fill === "none") target.remove();
        else target.style.fill = fill;
      }
    });
  }
  if (event === "sq1") trimSquareOneGuides(svg);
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
