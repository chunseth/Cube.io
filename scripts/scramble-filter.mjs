import { puzzles, eventInfo } from "cubing/puzzles";
import { randomScrambleForEvent } from "cubing/scramble";

// Regulation 4b3 limits the distance of the *state*, not the text length.
// Compare two small neighborhoods rather than solving each puzzle from scratch.
const nearSolved = new Map();
function key(state) {
  return Object.entries(state.patternData)
    .map(
      ([orbit, data]) =>
        data.pieces.join(",") +
        ":" +
        (orbit === "CENTERS" ? "" : data.orientation.join("")),
    )
    .join(";");
}
function visit(state, turns, depth, check, previous = "") {
  if (check(key(state))) return true;
  if (!depth) return false;
  for (const { face, move } of turns) {
    if (
      face !== previous &&
      visit(state.applyTransformation(move), turns, depth - 1, check, face)
    )
      return true;
  }
  return false;
}
function tooClose(event, model, state) {
  const cube = event === "222";
  const faces = cube ? "URFDLB" : event === "pyram" ? "ULRBulrb" : "ULRB";
  const depth = cube ? 3 : event === "pyram" ? 5 : 6;
  const turns = [...faces].flatMap((face) =>
    (cube ? ["", "2", "'"] : ["", "'"]).map((suffix) => ({
      face,
      move: model.moveToTransformation(face + suffix),
    })),
  );
  if (!nearSolved.has(event)) {
    const known = new Set();
    // The 2x2 has no fixed centers. All 24 solved orientations are equivalent.
    const orientations = cube
      ? ["", "x", "x2", "x'", "z", "z'"].flatMap((top) =>
          ["", "y", "y2", "y'"].map((front) => [top, front].join(" ")),
        )
      : [""];
    for (const orientation of orientations)
      visit(
        model.defaultPattern().applyAlg(orientation),
        turns,
        Math.ceil(depth / 2),
        (id) => {
          known.add(id);
          return false;
        },
      );
    nearSolved.set(event, known);
  }
  const known = nearSolved.get(event);
  return visit(state, turns, Math.floor(depth / 2), (id) => known.has(id));
}

// cubing.js identifies the two 30-degree halves of each Square-1 corner
// separately. A slice may never start on the second half of a corner.
const firstWedge = (piece) => piece % 3 !== (piece < 12 ? 1 : 2);
const canSlice = (pieces) => [0, 6, 12, 18].every((i) => firstWedge(pieces[i]));
function squareStates(pieces, flipped, depth, check, last = "") {
  if (check(String.fromCharCode(...pieces, flipped))) return true;
  if (!depth) return false;
  if (last !== "/") {
    const sliced = pieces
      .slice(0, 6)
      .concat(pieces.slice(12, 18), pieces.slice(6, 12), pieces.slice(18));
    if (squareStates(sliced, 1 - flipped, depth - 1, check, "/")) return true;
  }
  if (last === "rotate") return false;
  // A simultaneous top/bottom turn costs one move. Only retain positions
  // where the next slash is legal, including both endpoints of the search.
  const rotations = (layer) => {
    const choices = [];
    for (let i = 0; i < 12; i++) {
      if (firstWedge(layer[i]) && firstWedge(layer[(i + 6) % 12]))
        choices.push(layer.slice(i).concat(layer.slice(0, i)));
    }
    return choices;
  };
  const top = rotations(pieces.slice(0, 12)),
    bottom = rotations(pieces.slice(12));
  for (let t = 0; t < top.length; t++)
    for (let b = 0; b < bottom.length; b++)
      if (
        (t || b) &&
        squareStates(
          top[t].concat(bottom[b]),
          flipped,
          depth - 1,
          check,
          "rotate",
        )
      )
        return true;
  return false;
}
function validSquare(model, moves) {
  let current = model.defaultPattern();
  for (const part of moves.toString().split("/").entries()) {
    const [index, turn] = part;
    if (index) current = current.applyAlg("/");
    if (turn.trim()) current = current.applyAlg(turn.trim());
    if (!canSlice(current.patternData.WEDGES.pieces)) return false;
  }
  if (!nearSolved.has("sq1")) {
    const known = new Set();
    squareStates(
      model.defaultPattern().patternData.WEDGES.pieces,
      0,
      5,
      (id) => {
        known.add(id);
        return false;
      },
    );
    nearSolved.set("sq1", known);
  }
  const { WEDGES, EQUATOR } = current.patternData;
  return !squareStates(WEDGES.pieces, EQUATOR.orientation[1] / 3, 5, (id) =>
    nearSolved.get("sq1").has(id),
  );
}
// Center pieces of the same color are interchangeable on large cubes. Compare
// visible stickers, relabeling colors in encounter order to ignore rotations.
async function singleTurnCheck(puzzle, model, event) {
  const solved = model.defaultPattern();
  const near = new Set();
  if (event === "clock") {
    const key = (pattern) => pattern.patternData.DIALS.orientation.join(",");
    for (const side of [solved, solved.applyAlg("y2")]) {
      near.add(key(side));
      for (const pins of ["U", "D", "L", "R", "UL", "UR", "DL", "DR", "ALL"]) {
        let current = side;
        for (let i = 1; i < 12; i++) {
          current = current.applyAlg(pins + "1+");
          near.add(key(current));
          near.add(key(current.applyAlg("y2")));
        }
      }
    }
    return (state) => !near.has(key(state));
  }
  const svg = await puzzle.svg();
  const stickers = {};
  for (const [, orbit, index, orientation, fill] of svg.matchAll(
    /id="(\w+)-l(\d+)-o(\d+)"[^>]*?style="fill:\s*([^";]+)/g,
  )) {
    const group = (stickers[orbit] ??= []);
    (group[index] ??= [])[orientation] = fill;
  }
  const signature = (state) => {
    const labels = new Map();
    let result = "";
    for (const { orbitName, numOrientations } of model.definition.orbits) {
      const group = stickers[orbitName];
      const { pieces, orientation } = state.patternData[orbitName];
      for (let i = 0; i < pieces.length; i++) {
        const piece = group[pieces[i]];
        for (let j = 0; j < numOrientations; j++) {
          const color =
            piece[(j + numOrientations - orientation[i]) % numOrientations];
          if (!labels.has(color))
            labels.set(color, String.fromCharCode(65 + labels.size));
          result += labels.get(color);
        }
      }
    }
    return result;
  };
  const minx = event === "minx";
  const faces = minx
    ? "U D F B L DR BL FR BR FL R DL".split(" ")
    : [..."URFDLB"];
  near.add(signature(solved));
  for (const face of faces) {
    for (
      let width = 1;
      width <= (minx ? 1 : Math.floor(Number(event[0]) / 2));
      width++
    ) {
      const move =
        width === 1 ? face : (width > 2 ? String(width) : "") + face + "w";
      let current = solved;
      for (let i = 1; i < (minx ? 5 : 4); i++) {
        current = current.applyAlg(move);
        near.add(signature(current));
      }
    }
  }
  return (state) => !near.has(signature(state));
}
const singleTurnChecks = new Map();
export async function allowedState(event, moves) {
  if (
    ["444", "555", "666", "777", "minx", "clock", "444bf", "555bf"].includes(
      event,
    )
  ) {
    const puzzle = puzzles[eventInfo(event).puzzleID];
    const model = await puzzle.kpuzzle();
    if (!singleTurnChecks.has(puzzle.id))
      singleTurnChecks.set(
        puzzle.id,
        await singleTurnCheck(puzzle, model, event),
      );
    return singleTurnChecks.get(puzzle.id)(
      model.defaultPattern().applyAlg(moves),
    );
  }
  if (!["222", "pyram", "skewb", "sq1"].includes(event)) return true;
  const model = await puzzles[eventInfo(event).puzzleID].kpuzzle();
  if (event === "sq1") return validSquare(model, moves);
  return !tooClose(event, model, model.defaultPattern().applyAlg(moves));
}
export async function practiceScramble(event) {
  for (let i = 0; i < 24; i++) {
    const moves = await randomScrambleForEvent(event);
    if (await allowedState(event, moves)) return moves.toString();
  }
  throw new Error("No eligible scramble");
}
