import { practiceHistory, practiceOrder, drawCase } from "./practice";
import Cube from "cubejs";
import catalog from "../content/zbll.json";
import {
  AUFS,
  canonicalCube,
  f2lSolved,
  zbllSignature,
  solutionAlignment,
  trainerSetup,
} from "./lastLayer";
import type { Attempt, Case, Solve, Store } from "./models";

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

export function zbllSetup(c: ZbllCase): string {
  const options = c.algorithms.filter((m) => !/[SE]/.test(m));
  const auf = () => AUFS[Math.floor(Math.random() * 4)];
  const moves = options[Math.floor(Math.random() * options.length)];
  const setup = [auf(), trainerSetup(Cube.inverse(moves)), auf()]
    .filter(Boolean)
    .join(" ");
  if (identifyZbll(setup)?.id !== c.id)
    throw Error("Invalid ZBLL setup for " + c.name);
  return setup;
}

// Cover the set before offering at most one extra slow case between rounds.
export function zbllDeck(set: ZbllSet, allLearned = false) {
  let remaining = [...set.cases];
  let recent: string[] | undefined;
  return (attempts: Attempt[] = [], solves?: Solve[]) => {
    if (!set.cases.length) return "";
    const history = practiceHistory(
      set.cases,
      attempts,
      allLearned && !remaining.length,
      recent ?? practiceOrder(attempts, solves),
    );
    recent = history.recent;
    let item: ZbllCase | undefined;
    if (!remaining.length) {
      remaining = [...set.cases];
      const reviews = remaining.filter((c) => !history.blocked.has(c.id));
      const chance = Math.max(0, ...reviews.map((c) => history.bonus(c.id)));
      if (chance && Math.random() < chance)
        item = drawCase(reviews, history.bonus);
    }
    if (!item) {
      const eligible = remaining.filter((c) => !history.blocked.has(c.id));
      item = eligible[Math.floor(Math.random() * eligible.length)];
      remaining.splice(remaining.indexOf(item), 1);
    }
    recent.unshift(item.id);
    return zbllSetup(item);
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
