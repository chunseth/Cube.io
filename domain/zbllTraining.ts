import Cube from "cubejs";
import catalog from "../content/zbll.json";
import {
  AUFS,
  canonicalCube,
  f2lSolved,
  zbllSignature,
  solutionAlignment,
} from "./lastLayer";
import type { Attempt, Case, Store } from "./models";

export const zbllCases = catalog.flatMap(({ family, groups }) =>
  groups.flatMap(({ cases }, index) =>
    cases.map((c) => ({
      ...c,
      type: "ZBLL" as const,
      family,
      group: family + (index + 1),
    })),
  ),
);
export type ZbllCase = (typeof zbllCases)[number];
export type TrainingItem = Case | ZbllSet;
export type ZbllSet = {
  type: "ZBLL";
  id: string;
  name: string;
  cases: ZbllCase[];
};

const byId = new Map(zbllCases.map((c) => [c.id, c]));
const sets = new Map<string, ZbllSet>();
for (const c of zbllCases) {
  for (const key of ["all", c.family, c.group]) {
    if (!sets.has(key))
      sets.set(key, {
        type: "ZBLL",
        id: key,
        name:
          key === "all"
            ? "All ZBLL"
            : key === c.family
              ? `ZBLL ${key} family`
              : `ZBLL ${key}`,
        cases: [],
      });
    sets.get(key)!.cases.push(c);
  }
}
export function zbllSet(key = "all"): ZbllSet {
  return sets.get(key) ?? sets.get("all")!;
}

// Filter after resolving the family or group. An empty selection must stay empty.
export function zbllPracticeSet(
  key: string | undefined,
  learned: string[],
  learnedOnly = true,
): ZbllSet {
  const set = zbllSet(key);
  if (!learnedOnly) return set;
  const known = new Set(learned);
  return { ...set, cases: set.cases.filter((c) => known.has(c.id)) };
}

// Identify the scramble actually timed, including both U adjustments.
export function identifyZbll(scramble: string): ZbllCase | null {
  try {
    const cube = canonicalCube(scramble);
    if (!f2lSolved(cube) || cube.eo.some(Boolean)) return null;
    return byId.get("zbll-" + zbllSignature(cube)) ?? null;
  } catch {
    return null;
  }
}

function shuffled<T>(values: T[]): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function zbllSetup(c: ZbllCase): string {
  const options = c.algorithms.filter((m) => !/[SE]/.test(m));
  const auf = () => AUFS[Math.floor(Math.random() * 4)];
  const moves = options[Math.floor(Math.random() * options.length)];
  const setup = [auf(), Cube.inverse(moves), auf()].filter(Boolean).join(" ");
  if (identifyZbll(setup)?.id !== c.id)
    throw Error("Invalid ZBLL setup for " + c.name);
  return setup;
}

// Mix every member once per round. Avoid repeating a case across rounds.
export function zbllDeck(set: ZbllSet) {
  let remaining: ZbllCase[] = [];
  let last: ZbllCase | undefined;
  return () => {
    if (!set.cases.length) return "";
    if (!remaining.length) {
      remaining = shuffled(set.cases);
      const n = remaining.length - 1;
      if (n > 0 && remaining[n] === last)
        [remaining[0], remaining[n]] = [remaining[n], remaining[0]];
    }
    last = remaining.pop()!;
    return zbllSetup(last);
  };
}

export function zbllExecutions(cases: { id: string }[], attempts: Attempt[]) {
  const ids = new Set(cases.map((c) => c.id));
  return attempts.filter((a) => a.mode === "execution" && ids.has(a.caseId));
}

// Only use saved choices that still exist and solve the timed scramble.
export function zbllHint(
  scramble: string,
  selected: Store["selected"],
  order?: Store["solutionOrder"],
  custom?: Store["custom"],
) {
  const item = identifyZbll(scramble);
  if (!item) return null;
  for (const moves of [
    ...(selected[item.id] ?? []),
    ...(order?.[item.id] ?? []),
    item.algorithms[0],
  ]) {
    if (!item.algorithms.includes(moves) && !custom?.[item.id]?.includes(moves))
      continue;
    const alignment = solutionAlignment(scramble, moves, "ZBLL");
    if (alignment) return { name: item.name, moves, ...alignment };
  }
  return null;
}

export function zbllAttemptNames(attempts: Attempt[]) {
  const names = new Map<string, string>();
  for (const a of attempts) {
    const c = byId.get(a.caseId);
    if (c && a.mode === "execution") names.set(a.id, c.name);
  }
  return names;
}
