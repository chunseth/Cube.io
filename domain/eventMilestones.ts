import { benchmarks } from "../content/eventBenchmarks.json";
import { EventId, trainer } from "./events";
import { Solve } from "./models";
import { formatTime } from "./statistics";

// Units in the snapshot are seconds, moves or points. Runtime comparisons
// use integer centiseconds, hundredths of a move, or whole points.
const fto = {
  single: { goals: [120, 90, 60, 45, 30, 25, 20, 18, 16], world: 13.99 },
  average: { goals: [150, 120, 90, 60, 45, 30, 25, 22, 20], world: 17.11 },
};
const training = {
  oll: [8, 7, 6, 4.5, 3.8, 3, 2.3, 1.9, 1.65, 1.3],
  pll: [10, 9, 8, 6, 5, 4, 3.2, 2.6, 2.15, 1.7],
};
export const scoredEvent = (id: EventId) => id === "333fm" || id === "333mbf";
export function roundSize(event: EventId) {
  return ["666", "777", "444bf", "555bf", "333fm"].includes(event) ? 3 : 5;
}
export type Goal = {
  key: string;
  text: string;
  target: number;
  world: boolean;
  priority: number;
};
export const windowLabel = (n: number) =>
  n === 1 ? "single" : n === 3 ? "mo3" : `ao${n}`;
function benchmarkFor(event: EventId, window: number) {
  if (event === "zbll") return { goals: [], world: null };
  if (event === "oll" || event === "pll")
    return { goals: training[event], world: null };
  if (event === "333mbf") return benchmarks["333mbf"].single;
  const source = event === "fto" ? fto : benchmarks[event];
  if (window === 1) return source.single;
  if (window !== 12 && window !== 100) return source.average;

  // Estimate sustained pace from the event's single-to-average spread.
  // Cap the adjustment for events with unusually fast lucky singles.
  const { goals, world } = source.average;
  const spread = Math.min(0.3, (world - source.single.world) / world);
  const factor = 1 + spread * (window === 12 ? 1 / 3 : 2 / 3);
  const adjust = (seconds: number) => Math.round(seconds * factor * 100) / 100;
  const steps = goals.map((seconds) => {
    const precision = seconds >= 40 ? 1 : 10;
    return Math.round(seconds * factor * precision) / precision;
  });
  return { goals: steps, world: adjust(world) };
}

export function benchmarkNote(event: EventId, window: number) {
  if (trainer(event))
    return "Execution goals use CubeSkills’ estimated CFOP splits.";
  if (window === 12 || window === 100)
    return "These practice targets estimate sustained pace from the event’s single and average cutoffs.";
  const ranked = window === 1 || window === roundSize(event);
  if (!ranked) return "This practice window uses the event’s average targets.";
  if (event === "fto")
    return "The final target matches the 10th result in the unofficial Cubing Contests rankings.";
  const values = benchmarkFor(event, window);
  if (!("rank" in values)) return "";
  return `The final target uses the top ${values.rank} worldwide cutoff for WCA PB's`;
}

export function goalsFor(event: EventId, window: number): Goal[] {
  if (event === "333mbf" && window !== 1) return [];
  if (event === "333fm" && window !== 1 && window !== 3) return [];
  const single = window === 1;
  const multi = event === "333mbf";
  const moves = event === "333fm";
  const metric = windowLabel(window);
  const prefix = `global:${event}:${metric}:`;
  const values = benchmarkFor(event, window);
  const goals = [...values.goals];
  if (values.world !== null) goals.push(values.world);
  return goals.map((value, i) => {
    const final = value === values.world;
    const world = final && (single || window === roundSize(event));
    const time =
      value >= 60
        ? formatTime(value * 1000).replace(/\.00$/, "")
        : String(value);
    const suffix = single ? "solve" : metric;
    const text = multi
      ? value === 1
        ? "First point"
        : `${value}+ points`
      : moves
        ? `${value} moves or fewer${single ? "" : " · mo3"}`
        : final
          ? `${metric === "single" ? "Single" : metric} · ${formatTime(value * 1000)} or faster`
          : `First sub-${time} ${trainer(event) && single ? "execution" : suffix}`;
    const unit = multi ? "points" : moves ? "moves" : final ? "at-most" : "sub";
    return {
      key: prefix + unit + "-" + value,
      text,
      target: multi
        ? value
        : Math.round(value * 100) - (final || moves ? 0 : 1),
      world,
      priority:
        (world ? 100000 : 0) +
        Math.round((10000 * (i + 1)) / goals.length) +
        window,
    };
  });
}

// A time alone is never a Fewest Moves or Multi-Blind score.
export function eventScore(event: EventId, solve: Solve): number | null {
  const score = solve.score;
  if (
    !score ||
    score.event !== event ||
    solve.penalty === "DNF" ||
    !(solve.timeMs > 0)
  )
    return null;
  if (score.event === "333fm") {
    return Number.isInteger(score.moves) &&
      score.moves >= 1 &&
      score.moves <= 80 &&
      solve.timeMs <= 3600000
      ? score.moves
      : null;
  }
  const { solved, attempted } = score;
  const points = 2 * solved - attempted;
  return Number.isInteger(solved) &&
    Number.isInteger(attempted) &&
    solved >= 2 &&
    solved <= attempted &&
    Number.isSafeInteger(attempted) &&
    (solve.details?.event !== "333mbf" ||
      attempted === solve.details.scrambles.length) &&
    points >= 0 &&
    Math.floor(solve.timeMs / 1000) <= Math.min(3600, 600 * attempted)
    ? points
    : null;
}

export function scoreBests(event: EventId, solves: Solve[]) {
  const bests = new Map<number, number>();
  const scores = solves.map((s) => eventScore(event, s));
  scores.forEach((score, i) => {
    if (score === null) return;
    if (event === "333mbf") {
      bests.set(1, Math.max(bests.get(1) ?? 0, score));
      return;
    }
    bests.set(1, Math.min(bests.get(1) ?? Infinity, score * 100));
    const b = scores[i + 1],
      c = scores[i + 2];
    if (b != null && c != null)
      bests.set(
        3,
        Math.min(
          bests.get(3) ?? Infinity,
          Math.round(((score + b + c) * 100) / 3),
        ),
      );
  });
  return bests;
}

export function scoreDescription(event: EventId, solve: Solve) {
  const value = eventScore(event, solve);
  const score = solve.score;
  if (value === null || !score) return "Unscored";
  return score.event === "333fm"
    ? `${score.moves} moves`
    : `${score.solved}/${score.attempted} · ${value} pts`;
}

export function scoreSummary(event: EventId, solves: Solve[]) {
  if (!scoredEvent(event)) return null;
  const multi = event === "333mbf";
  const best = scoreBests(event, solves);
  const current = multi ? null : scoreBests(event, solves.slice(0, 3));
  const value = (n: number | undefined) =>
    n === undefined ? "—" : String(multi ? n : n / 100);
  const last = solves[0] && eventScore(event, solves[0]);
  const rows = [
    {
      label: multi ? "Points" : "Moves",
      current: last == null ? "—" : String(last),
      best: value(best.get(1)),
    },
  ];
  if (!multi)
    rows.push({
      label: "Mo3",
      current: value(current?.get(3)),
      best: value(best.get(3)),
    });
  return rows;
}
