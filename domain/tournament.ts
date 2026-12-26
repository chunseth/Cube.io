import Cube from "../vendor/cubejs";
import { FewestMovesDraft, MultiBlindSet, Solve, uid } from "./models";

export const HOUR = 60 * 60 * 1000;
export const multiLimit = (count: number) => Math.min(count, 6) * 600000;

export function resizeSet(
  count: number,
  previous?: MultiBlindSet,
): MultiBlindSet {
  if (!Number.isSafeInteger(count) || count < 2)
    throw Error("Enter at least two cubes.");
  return {
    event: "333mbf",
    count,
    scrambles: previous?.scrambles.slice(0, count) ?? [],
  };
}

// Generate in sequence so large sets don't flood the local puzzle worker.
// A blank slot marks a single cube selected for a replacement scramble.
export async function prepareSet(
  draft: MultiBlindSet,
  request: () => Promise<string>,
  cancelled: () => boolean,
  progress: (n: number) => void,
) {
  const scrambles = draft.scrambles.slice();
  const used = new Set(scrambles.filter(Boolean));
  for (let i = 0; i < draft.count; i++) {
    if (scrambles[i]) continue;
    for (let tries = 0; tries < 8; tries++) {
      if (cancelled()) return;
      const next = (await request()).trim();
      if (cancelled()) return;
      if (!next || used.has(next)) continue;
      scrambles[i] = next;
      used.add(next);
      progress(used.size);
      break;
    }
    if (!scrambles[i]) throw Error("Could not generate a distinct scramble.");
  }
  return { ...draft, scrambles };
}

export const completeSet = (set: MultiBlindSet) =>
  set.scrambles.length === set.count && set.scrambles.every(Boolean);
export function scrambleText(solve: Solve) {
  return solve.details?.event === "333mbf"
    ? solve.details.scrambles.map((s, i) => `${i + 1}. ${s}`).join("\n")
    : solve.scramble;
}

// Preserve existing lowercase wide moves when editing with caps back on.
export function capitalizeMoves(previous: string, value: string) {
  let start = 0;
  while (start < previous.length && previous[start] === value[start]) start++;
  let end = value.length;
  let oldEnd = previous.length;
  while (
    end > start &&
    oldEnd > start &&
    value[end - 1] === previous[oldEnd - 1]
  ) {
    end--;
    oldEnd--;
  }
  return (
    value.slice(0, start) +
    value.slice(start, end).toUpperCase() +
    value.slice(end)
  );
}

export function readSolution(text: string) {
  const input = text
    .replace(/[’‘′]/g, "'")
    .replace(/[^A-Za-z0-9'\s]/g, "")
    .trim();
  if (!input) return { error: "No solution submitted." };
  // A space distinguishes "R 2Uw" from "R2 Uw".
  const tokens = input
    .split(/\s+/)
    .flatMap(
      (part) => part.match(/(?:2?[URFDLB]w|[URFDLBxyz])(?:2'?|')?/gi) ?? [],
    );
  if (tokens.join("") !== input.replace(/\s/g, ""))
    return { error: "Use face turns, wide turns or x, y, z rotations." };
  if (tokens.length > 80)
    return { error: "More than 80 turns including rotations." };
  let moves = 0;
  const notation = tokens
    .map((token) => {
      const suffix =
        token.endsWith("2'") || token.endsWith("2")
          ? "2"
          : token.endsWith("'")
            ? "'"
            : "";
      const face = token.replace(/^2/, "")[0];
      if (/[xyz]/i.test(face)) return face.toLowerCase() + suffix;
      moves++;
      return (
        (/w/i.test(token) || /[urfdlb]/.test(face)
          ? face.toLowerCase()
          : face.toUpperCase()) + suffix
      );
    })
    .join(" ");
  if (!moves) return { error: "A solution needs at least one turn." };
  return { notation, moves };
}

export function judgeSolution(scramble: string, solution: string) {
  const parsed = readSolution(solution);
  if (!parsed.notation) return { reason: parsed.error };
  if (parsed.notation.replace(/( [xyz][2']?)+$/, "") === Cube.inverse(scramble))
    return { reason: "The solution reverses the scramble." };
  if (!new Cube().move(scramble).move(parsed.notation).isSolved())
    return { reason: "The solution leaves the cube unsolved." };
  return { moves: parsed.moves };
}

export function finishAttempt(
  draft: FewestMovesDraft | MultiBlindSet,
  now: number,
): Solve {
  if (draft.startedAt === undefined)
    throw Error("The attempt has not started.");
  const limit = draft.event === "333fm" ? HOUR : multiLimit(draft.count);
  const timeMs = Math.max(1, Math.min(limit, now - draft.startedAt));
  const base = {
    id: uid(),
    createdAt: draft.startedAt + timeMs,
    timeMs,
    source: "timer" as const,
  };
  if (draft.event === "333mbf") {
    if (!completeSet(draft)) throw Error("Missing scrambles.");
    return {
      ...base,
      penalty: "none",
      scramble: draft.scrambles[0],
      details: { event: "333mbf", scrambles: draft.scrambles },
    };
  }
  const { scramble, solution } = draft;
  const { moves, reason } = judgeSolution(scramble, solution);
  return {
    ...base,
    scramble,
    penalty: moves ? "none" : "DNF",
    score: moves ? { event: "333fm", moves } : undefined,
    details: { event: "333fm", solution, reason },
  };
}
