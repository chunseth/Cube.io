import type { Case, Store } from "./models";

type Solutions = Pick<Case, "id" | "algorithms">;
type Preferences = Pick<Store, "custom" | "selected" | "solutionOrder">;

// Move strings are stable across catalog updates. Append new choices and
// ignore old ones without changing the shared case or its setup.
export function orderedSolutions(store: Preferences, item: Solutions) {
  const { id, algorithms } = item;
  const available = new Set([...algorithms, ...(store.custom[id] ?? [])]);
  const preferred = store.solutionOrder?.[id] ?? store.selected[id] ?? [];
  return [...new Set([...preferred, ...available])].filter((m) =>
    available.has(m),
  );
}

export function selectSolution(
  store: Store,
  item: Solutions,
  moves: string,
  addCustom = false,
): Store {
  const { id } = item;
  const previous = store.selected[id] ?? [];
  const select = addCustom || !previous.includes(moves);
  const remaining = previous.filter((a) => a !== moves);
  const next = {
    ...store,
    selected: {
      ...store.selected,
      [id]: select ? [moves, ...remaining] : remaining,
    },
  };
  if (addCustom && !item.algorithms.includes(moves)) {
    next.custom = {
      ...store.custom,
      [id]: [...new Set([...(store.custom[id] ?? []), moves])],
    };
  }
  const manual = store.solutionOrder?.[id];
  if (manual && select) {
    next.solutionOrder = {
      ...store.solutionOrder,
      [id]: [moves, ...manual.filter((a) => a !== moves)],
    };
  }
  return next;
}

export function selectDailySolution(
  store: Store,
  item: Solutions,
  moves: string,
): Store {
  const next = selectSolution(store, item, moves);
  if (
    !next.selected[item.id].includes(moves) ||
    store.learned.includes(item.id)
  )
    return next;
  return { ...next, learned: [...store.learned, item.id] };
}

export function moveSolution(
  store: Store,
  item: Solutions,
  moves: string,
  step: -1 | 1,
): Store {
  const { id } = item;
  const order = orderedSolutions(store, item);
  const from = order.indexOf(moves);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return store;
  [order[from], order[to]] = [order[to], order[from]];
  const saved = store.selected[id] ?? [];
  return {
    ...store,
    solutionOrder: { ...store.solutionOrder, [id]: order },
    selected: {
      ...store.selected,
      [id]: order.filter((a) => saved.includes(a)),
    },
  };
}

export function resetSolutionOrder(store: Store, id: string): Store {
  const solutionOrder = { ...store.solutionOrder };
  delete solutionOrder[id];
  return { ...store, solutionOrder };
}
