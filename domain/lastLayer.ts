import Cube from "cubejs";

export const AUFS = ["", "U", "U2", "U'"] as const;

// Normalize common published notation without silently accepting unknown moves.
export function normalizeMoves(input: string): string {
  if (/[()]/.test(input)) {
    let depth = 0;
    for (const char of input) {
      if (char === "(") depth++;
      if (char === ")" && --depth < 0) break;
    }
    if (depth !== 0 || /\(\s*\)/.test(input))
      throw new Error("Use matching parentheses around a group of moves.");
  }
  const flat = input.replace(/[’′`]/g, "'").replace(/[()]/g, " ").trim();
  if (!flat) return "";
  return flat
    .split(/\s+/)
    .map((token) => {
      const match = /^([URFDLBurfdlbMESxyz])([w]?)([23]?)([']?)$/.exec(token);
      if (!match || (match[2] && !/^[URFDLB]$/.test(match[1])))
        throw new Error(`Unsupported move: ${token}`);
      const face = match[2] ? match[1].toLowerCase() : match[1];
      const power =
        match[3] === "2"
          ? "2"
          : match[3] === "3"
            ? match[4]
              ? ""
              : "'"
            : match[4];
      return face + power;
    })
    .join(" ");
}

export function canonicalCube(moves: string): Cube {
  const cube = new Cube().move(normalizeMoves(moves));
  cube.move(cube.upright());
  return cube;
}

export function normalizeSetup(moves: string): string {
  const normalized = normalizeMoves(moves);
  const rotation = new Cube().move(normalized).upright();
  return [normalized, rotation].filter(Boolean).join(" ");
}

export function f2lSolved(cube: Cube): boolean {
  return (
    cube.center.every((p, i) => p === i) &&
    cube.cp.slice(4).every((p, i) => p === i + 4) &&
    cube.ep.slice(4).every((p, i) => p === i + 4) &&
    cube.co.slice(4).every((o) => o === 0) &&
    cube.eo.slice(4).every((o) => o === 0)
  );
}

export function lastLayerOriented(cube: Cube): boolean {
  return cube.co.every((o) => o === 0) && cube.eo.every((o) => o === 0);
}

export function zbllSignature({ co, cp, ep }: Cube): string {
  // Starting AUF rotates positions. Final AUF cyclically renames pieces.
  // Use the same offset for corners and edges to keep their relationship.
  const keys = [];
  for (let i = 0; i < 4; i++) {
    const positions = [i, (i + 1) % 4, (i + 2) % 4, (i + 3) % 4];
    const perm = (pieces: number[]) =>
      positions.map((j) => (pieces[j] + 4 - cp[i]) % 4).join("");
    keys.push(
      [positions.map((j) => co[j]).join(""), perm(cp), perm(ep)].join("-"),
    );
  }
  return keys.sort()[0];
}

export function caseSignature(cube: Cube, type: "OLL" | "PLL"): string {
  const state = cube.clone();
  state.move(state.upright());
  if (!f2lSolved(state))
    throw new Error("Setup must leave the first two layers solved.");
  if (type === "PLL" && !lastLayerOriented(state))
    throw new Error("PLL setup must leave the last layer oriented.");
  const keys: string[] = [];
  if (type === "OLL") {
    for (const auf of AUFS) {
      const c = state.clone().move(auf);
      keys.push(c.co.slice(0, 4).join("") + ":" + c.eo.slice(0, 4).join(""));
    }
  } else {
    // Ignore both the starting U alignment and the final U alignment.
    for (const before of AUFS)
      for (const after of AUFS) {
        const c = new Cube().move(before).multiply(state).move(after);
        keys.push(c.cp.slice(0, 4).join("") + ":" + c.ep.slice(0, 4).join(""));
      }
  }
  return type + ":" + keys.sort()[0];
}

export function verifySetup(
  moves: string,
  type: "OLL" | "PLL",
  expected: string,
): boolean {
  try {
    return caseSignature(canonicalCube(moves), type) === expected;
  } catch {
    return false;
  }
}

export function solutionAlignment(
  setup: string,
  algorithm: string,
  type: "OLL" | "PLL" | "ZBLL",
): { before: string; after: string; restore: string } | null {
  try {
    const start = canonicalCube(setup);
    const moves = normalizeMoves(algorithm);
    if (!moves) return null;
    for (const before of AUFS) {
      const c = start.clone().move(before).move(moves);
      const restore = c.upright();
      c.move(restore);
      if (!f2lSolved(c) || !lastLayerOriented(c)) continue;
      if (type === "OLL") return { before, after: "", restore };
      for (const after of AUFS)
        if (c.clone().move(after).isSolved()) return { before, after, restore };
    }
  } catch {
    return null;
  }
  return null;
}

export function algorithmWorks(
  setup: string,
  algorithm: string,
  type: "OLL" | "PLL" | "ZBLL",
): boolean {
  return solutionAlignment(setup, algorithm, type) !== null;
}

export function solutionVariant(moves: string) {
  if (moves.includes("S")) return "S slice";
  if (moves.includes("M")) return "M slice";
  if (/[Ll]/.test(moves) && !/[Rr]/.test(moves)) return "Left-handed";
  return "Right-handed";
}

// A last-layer setup leaves the bottom two layers solved. Conjugating it
// by y is therefore equivalent to conjugating it by U. Keep an opening
// y as a U turn and express the remaining moves in the new frame.
export function trainerSetup(input: string): string {
  if (!input.includes("y")) return input;
  const normalized = normalizeMoves(input);
  const tokens = normalized.split(" ");
  const power = (move: string) =>
    move.endsWith("2") ? 2 : move.endsWith("'") ? 3 : 1;
  const suffix = ["", "", "2", "'"];
  const rotate: Record<string, string> = {
    F: "R",
    R: "B",
    B: "L",
    L: "F",
    f: "r",
    r: "b",
    b: "l",
    l: "f",
    x: "-z",
    z: "x",
    M: "S",
    S: "-M",
  };
  const convert = (opening: number) => {
    const moves: string[] = [];
    let frame = (4 - opening) % 4;
    if (opening) moves.push(AUFS[opening]);
    for (const token of tokens) {
      let face = token[0],
        turns = power(token);
      if (face === "y") {
        frame = (frame + turns) % 4;
        continue;
      }
      for (let i = 0; i < frame; i++) {
        const mapped = rotate[face] ?? face;
        if (mapped.startsWith("-")) turns = 4 - turns;
        face = mapped.slice(-1);
      }
      moves.push(face + suffix[turns]);
    }
    if (opening) moves.push(AUFS[4 - opening]);
    return moves.join(" ");
  };
  if (tokens[0].startsWith("y") && !new Cube().move(normalized).upright()) {
    const result = convert(power(tokens[0]));
    if (!result.includes("S")) return result;
  }
  return convert(0);
}

export function xRotationHint(scramble: string): string | null {
  const moves = scramble.split(/\s+/);
  const index = moves.findIndex((move) => /^x[2']?$/.test(move));
  if (index < 0) return null;
  const colors = ["yellow", "orange", "green", "white", "red", "blue"];
  const { center } = new Cube().move(moves.slice(0, index + 1).join(" "));
  return `After ${moves[index]}, face the ${colors[center[2]]} center with ${colors[center[0]]} on top.`;
}
