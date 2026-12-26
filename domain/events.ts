import type { Session, Store } from "./models";

export const events = {
  "222": "2×2",
  "333": "3×3",
  "444": "4×4",
  "555": "5×5",
  "666": "6×6",
  "777": "7×7",
  sq1: "Square-1",
  fto: "FTO",
  skewb: "Skewb",
  pyram: "Pyraminx",
  clock: "Clock",
  minx: "Megaminx",
  "333oh": "3×3 OH",
  "333bf": "3×3 Blind",
  "444bf": "4×4 Blind",
  "555bf": "5×5 Blind",
  "333fm": "Fewest Moves",
  "333mbf": "Multi-Blind",
  oll: "OLL Trainer",
  pll: "PLL Trainer",
  zbll: "ZBLL Trainer",
} as const;
export type EventId = keyof typeof events;
export function eventOf(session: Pick<Session, "id" | "event">): EventId {
  if (session.id === "oll-practice") return "oll";
  if (session.id === "pll-practice") return "pll";
  if (session.id === "zbll-practice") return "zbll";
  return Object.prototype.hasOwnProperty.call(events, session.event ?? "")
    ? (session.event as EventId)
    : "333";
}
export function trainer(event: EventId) {
  if (event === "zbll") return "ZBLL";
  return event === "oll" ? "OLL" : event === "pll" ? "PLL" : null;
}
export function usesInspection(event: EventId) {
  return !trainer(event) && !event.endsWith("bf") && event !== "333fm";
}
export function successfulSolves(store: Store) {
  const attempts = new Set(store.attempts.map((a) => a.id));
  return store.sessions.reduce(
    (n, s) =>
      trainer(eventOf(s))
        ? n
        : n +
          s.solves.filter((x) => x.penalty !== "DNF" && !attempts.has(x.id))
            .length,
    0,
  );
}
