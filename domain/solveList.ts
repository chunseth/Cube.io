import { Session, Solve, Store } from "./models";
import { eventOf, events } from "./events";
import { scoreDescription } from "./eventMilestones";
import { scrambleText } from "./tournament";
import { formatTime, resultMs } from "./statistics";

type TimedResult = Pick<Solve, "timeMs" | "penalty">;

export const solveTime = (solve: TimedResult) =>
  solve.penalty === "+2"
    ? `${formatTime(solve.timeMs)}+`
    : formatTime(resultMs(solve));

export const solveTitle = (solve: TimedResult) => {
  const result = formatTime(resultMs(solve));
  return solve.penalty === "+2"
    ? `${result} (${formatTime(solve.timeMs)} +2)`
    : result;
};

export const dateText = (date: number) =>
  new Date(date).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function solveText(solve: Solve, session: Session) {
  const event = eventOf(session);
  const lines = [
    solveTitle(solve),
    `${events[event]} · ${dateText(solve.createdAt)}`,
  ];
  if (solve.score) lines.push(scoreDescription(event, solve));
  lines.push(
    solve.details?.event === "333mbf" ? "Scrambles:" : "Scramble:",
    scrambleText(solve),
  );
  if (solve.details?.event === "333fm")
    lines.push(`Solution: ${solve.details.solution}`);
  lines.push(`Session: ${session.name}`);
  if (solve.comment) lines.push(`Comment: ${solve.comment}`);
  return lines.join("\n");
}

export function selectSolves(
  solves: Solve[],
  options: {
    query: string;
    sort: "date" | "time";
    direction: "ascending" | "descending";
    hasPenalty: boolean;
    hasComment: boolean;
    caseNames?: ReadonlyMap<string, string>;
  },
) {
  const query = options.query.trim().toLowerCase();
  return solves
    .filter(
      (s) =>
        (!options.hasPenalty || s.penalty !== "none") &&
        (!options.hasComment || !!s.comment?.trim()) &&
        (!query ||
          [
            solveTitle(s),
            s.penalty === "+2" ? solveTime(s) : "",
            options.caseNames?.get(s.id) ?? "",
            s.scramble,
            ...(s.details?.event === "333mbf"
              ? s.details.scrambles
              : [s.details?.solution ?? ""]),
            s.comment ?? "",
            new Date(s.createdAt).toLocaleString(),
          ].some((v) => v.toLowerCase().includes(query))),
    )
    .sort((a, b) => {
      const av = options.sort === "date" ? a.createdAt : resultMs(a);
      const bv = options.sort === "date" ? b.createdAt : resultMs(b);
      const difference =
        av === bv ? b.createdAt - a.createdAt : av < bv ? -1 : 1;
      return (options.direction === "ascending" ? 1 : -1) * difference;
    });
}
export function removeSolve(store: Store, solveId: string): Store {
  return {
    ...store,
    attempts: store.attempts.filter((attempt) => attempt.id !== solveId),
    sessions: store.sessions.map((session) => {
      if (!session.solves.some((solve) => solve.id === solveId)) return session;
      return {
        ...session,
        solves: session.solves.filter((solve) => solve.id !== solveId),
      };
    }),
  };
}

export function moveSolve(
  store: Store,
  solveId: string,
  targetId: string,
): Store {
  const source = store.sessions.find((s) =>
    s.solves.some((x) => x.id === solveId),
  );
  const solve = source?.solves.find((x) => x.id === solveId);
  if (
    !source ||
    !solve ||
    source.id === targetId ||
    !store.sessions.some((s) => s.id === targetId)
  )
    return store;
  return {
    ...store,
    sessions: store.sessions.map((s) => {
      if (s.id === source.id)
        return { ...s, solves: s.solves.filter((x) => x.id !== solveId) };
      if (s.id === targetId)
        return {
          ...s,
          hasAo5: s.hasAo5 || s.solves.length + 1 >= 5,
          solves: [...s.solves, solve].sort(
            (a, b) => b.createdAt - a.createdAt,
          ),
        };
      return s;
    }),
  };
}
