import { eventOf, trainer, usesInspection } from "./events";
import type { Store } from "./models";
import { activateSession } from "./sessions";

export type Tab = "Timer" | "Session" | "Train" | "Algorithms" | "Progress";

// The current screen changes only through a real tab press or Open timer.
export const steps = {
  time: { tab: "Timer" },
  session: { tab: "Timer", target: "Session" },
  review: { tab: "Session" },
  timer: { tab: "Session", target: "Timer" },
  stackmat: { tab: "Timer" },
  penalty: { tab: "Timer" },
  create: { tab: "Timer" },
  swipe: { tab: "Timer" },
  inspect: { tab: "Timer" },
  algorithms: { tab: "Timer", target: "Algorithms" },
  learn: { tab: "Algorithms" },
  train: { tab: "Algorithms", target: "Train" },
  trainer: { tab: "Train" },
  open: { tab: "Train" },
  done: { tab: "Timer" },
} as const satisfies Record<string, { tab: Tab; target?: Tab }>;

export type Step = keyof typeof steps;
const swipeSteps = {
  stackmat: {
    key: "ArrowDown",
    x: 0,
    y: 80,
    label: "Swipe down ↓",
    action: "Enter Stackmat time",
  },
  penalty: {
    key: "ArrowUp",
    x: 0,
    y: -80,
    label: "Swipe up ↑",
    action: "Change penalty",
  },
  swipe: {
    key: "ArrowRight",
    x: 80,
    y: 0,
    label: "Swipe right →",
    action: "New scramble",
  },
};
export function guidedSwipe(step?: Step) {
  return step === "stackmat" || step === "penalty" || step === "swipe"
    ? swipeSteps[step]
    : undefined;
}

export type Practice = { step: Step; store: Store };
export type PracticeAction =
  | { type: "tab"; tab: Tab }
  | { type: "update"; change: (s: Store) => Store }
  | { type: "reviewed" | "swiped" | "back" }
  | { type: "trainer" | "open"; puzzle: "OLL" | "PLL" };

export function practiceType(store: Store) {
  return store.cases.find((c) => c.id === store.learned[0])?.type;
}

export function targetTab(step: Step) {
  const current = steps[step];
  return "target" in current ? current.target : undefined;
}

// Only a disposable store is passed to this reducer. No achievement or save actions.
export function practiceReducer(
  state: Practice,
  action: PracticeAction,
): Practice {
  const { store, step } = state;
  switch (action.type) {
    case "tab": {
      if (targetTab(step) !== action.tab) return state;
      const after = {
        Session: "review",
        Timer: "stackmat",
        Algorithms: "learn",
        Train: "trainer",
      } as const;
      return { ...state, step: after[action.tab] };
    }
    case "reviewed":
      return step === "review" ? { ...state, step: "timer" } : state;
    case "swiped":
      if (step !== "swipe") return state;
      if (!usesInspection(eventOf(store.sessions[0])))
        return { ...state, step: "algorithms" };
      return {
        step: "inspect",
        store: {
          ...store,
          preferences: { ...store.preferences, inspection: true },
        },
      };
    case "trainer":
      return step === "trainer" && action.puzzle === practiceType(store)
        ? { ...state, step: "open" }
        : state;
    case "back":
      return step === "open" ? { ...state, step: "trainer" } : state;
    case "open":
      if (step !== "open" || action.puzzle !== practiceType(store))
        return state;
      return {
        step: "done",
        store: activateSession(
          store,
          action.puzzle.toLowerCase() + "-practice",
        ),
      };
    case "update": {
      const next = action.change(store);
      const session = next.sessions.find((s) => s.id === next.activeSessionId);
      if (!session) return state;
      const latest = session.solves[0];
      const previous = store.sessions.find((s) => s.id === session.id)
        ?.solves[0];
      if (
        step === "stackmat" &&
        latest?.source === "manual" &&
        latest.id !== previous?.id
      )
        return { step: "penalty", store: next };
      if (
        step === "penalty" &&
        latest &&
        latest.id === previous?.id &&
        latest !== previous
      )
        return { step: "create", store: next };
      if (step === "review" || step === "timer")
        return { ...state, store: next };
      if (
        step === "create" &&
        !store.sessions.some((s) => s.id === session.id)
      ) {
        const event = eventOf(session);
        if (event !== "333" && !trainer(event))
          return { step: "swipe", store: next };
      }
      if (
        (step === "time" || step === "inspect") &&
        session.solves[0]?.source === "timer" &&
        !store.sessions.find((s) => s.id === session.id)?.solves.length
      )
        return {
          step: step === "time" ? "session" : "algorithms",
          store: next,
        };
      if (step === "learn" && practiceType(next))
        return { step: "train", store: next };
      return state;
    }
  }
}
