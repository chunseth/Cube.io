import bundled from "../content/cases.json";
import { Case, Store } from "./models";
import { zbllCases } from "./zbllTraining";

export const bundledCases = bundled as Case[];
export const bundledById = new Map(bundledCases.map((c) => [c.id, c]));

// Previous releases persisted the entire source catalog. Retire only entries
// with that provenance. User-authored moves and matching current solutions stay.
export function migrateCase(old: Case): Case {
  const base = bundledById.get(old.id);
  // Apply preset corrections once so later content studio edits survive reload.
  if (base?.twoLookVersion && (old.twoLookVersion ?? 0) < base.twoLookVersion)
    old = {
      ...old,
      twoLook: base.twoLook,
      twoLookVersion: base.twoLookVersion,
    };
  const retired = new Set(["speedcubedb", "cubeio", "jperm"]);
  if (old.solutionVersion !== base?.solutionVersion) {
    retired.add("cubing.io");
    retired.add("cubeskills");
  }
  const obsolete =
    old.algorithmSources?.filter((s) => retired.has(s.source)) ?? [];
  const setups =
    old.setups?.filter((s) => retired.has(s.source) && s.kind !== "trainer") ??
    [];
  if (
    !base ||
    (!obsolete.length &&
      !setups.length &&
      !old.sources?.some((s) =>
        retired.has(s.name.toLowerCase().replace(/[ .]/g, "")),
      ))
  )
    return old;
  const removed = new Set(obsolete.map((s) => s.moves));
  for (const s of setups) if (s.derivedFrom) removed.add(s.derivedFrom);
  return {
    ...old,
    solutionVersion: base.solutionVersion,
    setup: setups.some(
      (s) =>
        s.moves === old.setup &&
        (s.kind !== "inverse" || s.derivedFrom === old.algorithms[0]),
    )
      ? base.setup
      : old.setup,
    algorithms: [
      ...new Set([
        ...base.algorithms,
        ...old.algorithms.filter((a) => !removed.has(a)),
      ]),
    ],
    sources: base.sources,
    algorithmSources: base.algorithmSources,
    setups: [
      ...(base.setups ?? []),
      ...(old.setups ?? []).filter(
        (s) => !setups.includes(s) && !base.setups?.some((b) => b.id === s.id),
      ),
    ],
  };
}

// Fill old placeholders while preserving authored content and user progress.
export function mergeBundledCases(saved?: Case[]): Case[] {
  return bundledCases.map((base) => {
    const savedCase = saved?.find((c) => c.id === base.id);
    if (!savedCase) return base;
    const old = migrateCase(savedCase);
    const setupIds = new Set(base.setups?.map((s) => s.id));
    return {
      ...base,
      ...old,
      family:
        !old.family || old.family === "Unassigned" || old.family === "PLL"
          ? base.family
          : old.family,
      setup: old.setup?.trim() || base.setup,
      algorithms: [...new Set([...base.algorithms, ...(old.algorithms ?? [])])],
      answers: old.answers?.length >= 2 ? old.answers : base.answers,
      imageId: base.imageId,
      signature: base.signature,
      solutionVersion: base.solutionVersion,
      sources: base.sources,
      algorithmSources: base.algorithmSources,
      setups: [
        ...(base.setups ?? []),
        ...(old.setups ?? []).filter((s) => !setupIds.has(s.id)),
      ],
    };
  });
}

export function restoreCatalog(
  store: Pick<Store, "cases" | "selected" | "custom" | "solutionOrder">,
) {
  const cases = mergeBundledCases(store.cases);
  const selected = { ...store.selected };
  const solutionOrder = { ...store.solutionOrder };
  for (const c of [...cases, ...zbllCases]) {
    for (const lists of [selected, solutionOrder]) {
      if (!lists[c.id]) continue;
      const saved = new Set<string>();
      for (const moves of lists[c.id]) {
        if (
          c.algorithms.includes(moves) ||
          store.custom[c.id]?.includes(moves)
        ) {
          saved.add(moves);
          continue;
        }
        const replacement = c.algorithmSources?.find((s) =>
          s.replaces?.includes(moves),
        );
        if (replacement) saved.add(replacement.moves);
      }
      if (saved.size) lists[c.id] = [...saved];
      else delete lists[c.id];
    }
  }
  return { cases, selected, solutionOrder };
}
