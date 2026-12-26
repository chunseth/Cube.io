import zbllCatalog from "../content/zbll.json";
import { EventId, eventOf, trainer, events } from "./events";
import {
  goalsFor,
  scoreBests,
  scoredEvent,
  windowLabel,
} from "./eventMilestones";
import { Session, Solve, Store } from "./models";
import { average, resultMs } from "./statistics";

export type AchievementContext = { learning?: "learn" | "setup" };
export type UpdateStore = (
  fn: (store: Store) => Store,
  context?: AchievementContext,
) => void;
export const RECORD_WINDOWS = [1, 3, 5, 12, 100] as const;
export type RecordWindow = (typeof RECORD_WINDOWS)[number];
export type RecordResult = { window: RecordWindow; timeMs: number };
export type RecordScroll = {
  id: string;
  sessionId: string;
  solveId: string;
  records: RecordResult[];
};
export type AchievementBanner = {
  id: string;
  text: string;
  keys: string[];
  event?: EventId;
  world?: boolean;
};
const solveCounts = [100, 500, 1000, 2000, 5000, 10000];
const learningCounts = { OLL: [1, 5, 20, 29, 50, 57], PLL: [1, 10, 21] };
const zbllCounts = [1, 5, 10, 20, 50, 100, 150, 200, 250, 300, 350, 400, 450];

const valueFor = (solves: Solve[], window: RecordWindow) =>
  window === 1
    ? solves[0]
      ? resultMs(solves[0])
      : null
    : average(solves, window);
const displayValue = (value: number, window: RecordWindow) =>
  window === 1 ? value : Math.round(value / 10) * 10;
export const recordLabel = windowLabel;

type Bests = Map<RecordWindow, number>;
const recordsCache = new WeakMap<Solve[], Bests>();
// Normal solves only add a new rolling window. Edits rebuild the affected session.
function sessionBests(solves: Solve[], previous?: Solve[]): Bests {
  const cached = recordsCache.get(solves);
  if (cached) return cached;
  const appended =
    previous &&
    solves.length === previous.length + 1 &&
    previous.every((solve, i) => solve === solves[i + 1]);
  const bests: Bests = appended ? new Map(sessionBests(previous)) : new Map();
  for (const window of RECORD_WINDOWS) {
    const count = appended ? 1 : Math.max(0, solves.length - window + 1);
    for (let i = 0; i < count; i++) {
      const value = valueFor(solves.slice(i, i + window), window);
      if (value !== null && Number.isFinite(value))
        bests.set(
          window,
          Math.min(bests.get(window) ?? Infinity, displayValue(value, window)),
        );
    }
  }
  recordsCache.set(solves, bests);
  return bests;
}

function learningMilestones(store: Store, known: Set<string>) {
  const milestones: {
    key: string;
    text: string;
    priority: number;
    full: boolean;
  }[] = [];
  for (const type of ["OLL", "PLL"] as const) {
    const cases = store.cases.filter((c) => c.type === type);
    const count = cases.filter((c) => known.has(c.id)).length;
    for (const n of learningCounts[type]) {
      if (count >= n)
        milestones.push({
          key: `global:learned-${type}-${n}`,
          text: `Learned ${n} ${type}`,
          priority: n,
          full: false,
        });
    }
    const twoLook = cases.filter((c) => c.twoLook);
    if (twoLook.length && twoLook.every((c) => known.has(c.id)))
      milestones.push({
        key: `global:2-look-${type}`,
        text: `Learned 2 Look ${type}`,
        priority: 100,
        full: false,
      });
    if (cases.length && cases.every((c) => known.has(c.id)))
      milestones.push({
        key: `global:full-${type}`,
        text: `Learned ${type === "OLL" ? 57 : 21} ${type}`,
        priority: 200,
        full: true,
      });
  }
  return milestones;
}

type Candidate = {
  key: string;
  text: string;
  priority: number;
  event?: EventId;
  world?: boolean;
};
type Notice = Omit<Candidate, "priority">;

function zbllLearningMilestones(known: Set<string>): Notice[] {
  const completedGroups: Notice[] = [];
  let total = 0;
  for (const { family, groups } of zbllCatalog) {
    for (const [index, { cases }] of groups.entries()) {
      const learned = cases.filter((c) => known.has(c.id)).length;
      total += learned;
      if (learned === cases.length) {
        const group = family + (index + 1);
        completedGroups.push({
          key: `global:zbll-group-${group}`,
          text: `${group} ZBLLs learned`,
        });
      }
    }
  }
  const milestones = zbllCounts
    .filter((n) => total >= n)
    .map((n) => ({
      key: `global:learned-ZBLL-${n}`,
      text: `Learned ${n} ZBLL`,
    }));
  milestones.push(...completedGroups);
  if (total === 472)
    milestones.push({
      key: "global:learned-ZBLL-472",
      text: "Great Job learning Full ZBLL!",
    });
  return milestones;
}

function evaluate(store: Store, previous?: Store, now = Date.now()) {
  const achievements = { ...store.achievements };
  // Rebuild current event awards so edits and removals retract invalid goals.
  for (const key of Object.keys(achievements)) {
    const [scope, event] = key.split(":");
    if (
      (scope === "global" &&
        Object.prototype.hasOwnProperty.call(events, event)) ||
      /^[^:]+:(sub-\d+|solves-\d+)$/.test(key)
    )
      delete achievements[key];
  }
  const candidates: Candidate[] = [];
  const attempts = new Map(store.attempts.map((a) => [a.id, a]));
  const progress = new Map<
    EventId,
    { count: number; bests: Map<number, number> }
  >();
  for (const session of store.sessions) {
    if (!session.solves.length) continue;
    const event = eventOf(session);
    const practice = trainer(event);
    const eligible = (s: Solve) => {
      const attempt = attempts.get(s.id);
      return practice
        ? attempt?.mode === "execution" &&
            attempt.caseId.startsWith(practice.toLowerCase() + "-")
        : !attempt;
    };
    const solves = session.solves.every(eligible)
      ? session.solves
      : session.solves.filter(eligible);
    if (!solves.length) continue;
    const entry = progress.get(event) ?? {
      count: 0,
      bests: new Map<number, number>(),
    };
    progress.set(event, entry);
    const old = previous?.sessions.find((s) => s.id === session.id)?.solves;
    // Compute complete windows locally before merging personal bests by event.
    const scored = scoredEvent(event);
    entry.count += scored ? 0 : solves.length;
    const results = scored
      ? scoreBests(event, solves)
      : sessionBests(solves, old);
    for (const [window, value] of results) {
      const score = scored ? value : value / 10;
      const best = entry.bests.get(window);
      if (
        best === undefined ||
        (event === "333mbf" ? score > best : score < best)
      )
        entry.bests.set(window, score);
    }
  }
  const add = (candidate: Candidate) => {
    achievements[candidate.key] = store.achievements[candidate.key] ?? now;
    candidates.push(candidate);
  };
  for (const [event, { count, bests }] of progress) {
    for (const [window, value] of bests) {
      for (const goal of goalsFor(event, window)) {
        if (event === "333mbf" ? value >= goal.target : value <= goal.target)
          add({
            key: goal.key,
            text: goal.text,
            priority: goal.priority,
            world: goal.world,
            event,
          });
      }
    }
    for (const n of solveCounts)
      if (count >= n)
        add({
          key: `global:${event}:solves-${n}`,
          text: `${n.toLocaleString("en-US")} ${trainer(event) ? "executions" : "solves"} completed`,
          priority: n / 100000,
          event,
        });
  }
  const known = new Set(store.learned);
  const learning = learningMilestones(store, known);
  const zbllLearning = zbllLearningMilestones(known);
  for (const milestone of [...learning, ...zbllLearning])
    achievements[milestone.key] = achievements[milestone.key] ?? now;
  return {
    store: { ...store, achievements },
    candidates,
    learning,
    zbllLearning,
  };
}

// Loading existing progress establishes a quiet baseline, never a notification burst.
export function evaluateAchievements(store: Store): Store {
  return evaluate(store).store;
}

function scrollFor(
  session: Session,
  solveId: string,
  id: string,
  previous?: Session,
): RecordScroll | null {
  if (scoredEvent(eventOf(session))) return null;
  const index = session.solves.findIndex((s) => s.id === solveId);
  if (index < 0) return null;
  const appended =
    index === 0 &&
    previous &&
    previous.solves.length + 1 === session.solves.length &&
    previous.solves.every((solve, i) => solve === session.solves[i + 1]);
  const older = sessionBests(
    appended ? previous.solves : session.solves.slice(index + 1),
  );
  const current = sessionBests(session.solves);
  const records: RecordResult[] = [];
  for (const window of RECORD_WINDOWS) {
    const raw = valueFor(session.solves.slice(index, index + window), window);
    if (raw === null || !Number.isFinite(raw)) continue;
    const value = displayValue(raw, window);
    if (
      value < (older.get(window) ?? Infinity) &&
      value <= (current.get(window) ?? Infinity)
    )
      records.push({ window, timeMs: value });
  }
  return records.length
    ? { id, sessionId: session.id, solveId, records }
    : null;
}

export type AchievementState = {
  store: Store;
  banners: AchievementBanner[];
  record: RecordScroll | null;
};
export const createAchievementState = (store: Store): AchievementState => ({
  store: evaluateAchievements(store),
  banners: [],
  record: null,
});
export type AchievementAction =
  | { type: "load"; store: Store }
  | {
      type: "update";
      fn: (s: Store) => Store;
      context?: AchievementContext;
      now: number;
    }
  | { type: "dismiss-banner"; id: string }
  | { type: "dismiss-record"; id: string };

export function achievementReducer(
  state: AchievementState,
  action: AchievementAction,
): AchievementState {
  if (action.type === "load") return createAchievementState(action.store);
  if (action.type === "dismiss-banner")
    return {
      ...state,
      banners: state.banners.filter((b) => b.id !== action.id),
    };
  if (action.type === "dismiss-record")
    return state.record?.id === action.id ? { ...state, record: null } : state;
  const previous = state.store;
  const result = evaluate(action.fn(previous), previous, action.now);
  const store = result.store;
  const isNew = (key: string) => previous.achievements[key] === undefined;
  const newLearning = result.learning.filter((m) => isNew(m.key));
  let candidates: Notice[] = [];
  if (action.context?.learning === "setup") {
    // OLL and PLL presets celebrate full sets.
    candidates = newLearning.filter((m) => m.full);
  } else if (action.context?.learning === "learn") {
    candidates = newLearning
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 1);
  }
  // Only newly added solves or actual result corrections can celebrate speed milestones.
  let record = state.record;
  let resultsChanged = false;
  const previousSolves = new Map(
    previous.sessions.flatMap((s) => s.solves.map((v) => [v.id, v] as const)),
  );
  for (const session of store.sessions) {
    const oldSession = previous.sessions.find((s) => s.id === session.id);
    if (oldSession?.solves === session.solves) continue;
    for (const solve of session.solves) {
      const old = previousSolves.get(solve.id);
      if (
        !old ||
        old.timeMs !== solve.timeMs ||
        old.penalty !== solve.penalty ||
        old.score !== solve.score
      )
        resultsChanged = true;
    }
    const added = session.solves.find((s) => !previousSolves.has(s.id));
    if (added)
      record = scrollFor(
        session,
        added.id,
        `${session.id}:${added.id}:${action.now}`,
        oldSession,
      );
  }
  if (record && record === state.record) {
    const session = store.sessions.find((s) => s.id === record!.sessionId);
    const oldSession = previous.sessions.find(
      (s) => s.id === record!.sessionId,
    );
    if (!session) record = null;
    else if (oldSession?.solves !== session.solves)
      record = scrollFor(session, record.solveId, record.id);
  }
  if (resultsChanged && !candidates.length)
    candidates = result.candidates
      .filter((m) => isNew(m.key))
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 1);
  if (action.context?.learning)
    candidates.push(...result.zbllLearning.filter((m) => isNew(m.key)));
  const banners = state.banners.filter((b) =>
    b.keys.every((key) => store.achievements[key] !== undefined),
  );
  for (const candidate of candidates)
    banners.push({
      id: `${candidate.key}:${action.now}`,
      text: candidate.text,
      event: candidate.event,
      world: candidate.world,
      keys: [candidate.key],
    });
  return { store, banners, record };
}
