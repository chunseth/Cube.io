// The timer uses white up and green front. Last-layer trainers use yellow up.
const standard = {
  U: "#fbfbf4",
  R: "#d96568",
  F: "#61a88b",
  D: "#f4d45b",
  L: "#e7a75f",
  B: "#709fc4",
};
const vivid = {
  U: "#ffffff",
  R: "#ff2437",
  F: "#00ed70",
  D: "#ffeb00",
  L: "#ff8300",
  B: "#1684ff",
};
export const stickerOutline = "#07101a";

export function cubePalette(
  whiteTop: boolean,
  bright = false,
): Record<string, string> {
  const palette = bright ? vivid : standard;
  return whiteTop
    ? palette
    : {
        ...palette,
        U: palette.D,
        D: palette.U,
        L: palette.R,
        R: palette.L,
      };
}

// cubing.js uses different SVG color names and hex codes across puzzles.
// Translate the source paints before the browser normalizes them to RGB.
function svgPaints(bright: boolean): Record<string, string> {
  const { U, R, F, D, L, B } = cubePalette(true, bright);
  const gray = bright ? "#929aa7" : "#939dac";
  return {
    white: U,
    "#ffffff": U,
    red: R,
    "#ff0000": R,
    limegreen: F,
    "#44ee00": F,
    "#008800": F,
    yellow: D,
    "#f4f400": D,
    orange: L,
    "#ff8000": L,
    "#26f": B,
    "#2266ff": B,
    "#0000ff": B,
    black: stickerOutline,
    "#000000": stickerOutline,
    "#888": stickerOutline,

    // FTO and Megaminx have more than six faces.
    "#aaaaaa": gray,
    "#888888": gray,
    "#8800dd": bright ? "#9d50ff" : "#9b83cf",
    "#e8d0a0": bright ? "#ffcf9a" : "#dfbfa4",
    "#3399ff": bright ? "#14e2ff" : "#79d5dc",
    "#99ff00": bright ? "#adff12" : "#b1cf72",
    "#ff66cc": bright ? "#ff64cf" : "#e68db9",

    // Square-1 uses gray polygons for the space outside each layer.
    "#d8d8d8": "none",

    // Clock faces, pins, markers and hands.
    "#113366": bright ? "#143e73" : "#203c5b",
    "#ccddee": U,
    "#446699": B,
    "#88aacc": bright ? "#87caff" : "#a2c4de",
    "#ffcc44": D,
    "#cc0000": R,
    "#cc6600": L,
    "#77889999": B + "80",
    "#d9d9d9": U,
  };
}
const palettes = { normal: svgPaints(false), bright: svgPaints(true) };

export function themeDiagram(svg: string, bright: boolean) {
  const paints = bright ? palettes.bright : palettes.normal;
  // Match both inline styles and presentation attributes, including those
  // on shared SVG definitions. Preserve transparent Clock hands and masks.
  return svg.replace(
    /(\b(?:fill|stroke)(?:\s*:\s*|="))(#[\da-f]+|[a-z]+)/gi,
    (_, prefix: string, paint: string) =>
      prefix + (paints[paint.toLowerCase()] ?? paint),
  );
}
