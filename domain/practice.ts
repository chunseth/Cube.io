import type { Attempt, Solve } from "./models";
import { resultMs } from "./statistics";

// Restore the active session's order without borrowing solves from other trainers.
export function practiceOrder(attempts: Attempt[], solves?: Solve[]) {
  const session = solves && new Set(solves.map((s) => s.id));
  return attempts
    .filter((a) => a.mode === "execution" && (!session || session.has(a.id)))
    .map((a) => a.caseId);
}

export function practiceHistory(
  pool: { id: string }[],
  attempts: Attempt[],
  allLearned: boolean,
  order = practiceOrder(attempts),
) {
  const ids = new Set(pool.map((c) => c.id));
  const gap = Math.min(5, Math.max(0, ids.size - 3));
  // Read newest first. A second occurrence before full coverage blocks a
  // third. Older entries cannot affect the next draw, even across shuffles.
  const seen = new Set<string>();
  const blocked = new Set<string>();
  const recent: string[] = [];
  for (const id of order) {
    if (!ids.has(id)) continue;
    if (recent.length < gap || seen.has(id)) blocked.add(id);
    seen.add(id);
    recent.push(id);
    if (seen.size === ids.size) break;
  }
  const medians = allLearned
    ? executionMedians(ids, attempts, 3)
    : new Map<string, number>();
  const sorted = [...medians.values()].sort((a, b) => a - b);
  const typical = sorted[Math.floor((sorted.length - 1) / 2)];
  const bonus = (id: string) => {
    const time = medians.get(id);
    return time && typical ? Math.min(0.5, Math.max(0, time / typical - 1)) : 0;
  };
  return { blocked, recent, bonus };
}

// Attempts are newest first. OLL can start prioritizing on the first pass.
function executionMedians(
  ids: Set<string>,
  attempts: Attempt[],
  minimum: number,
) {
  const times = new Map<string, number[]>();
  for (const a of attempts) {
    if (a.mode !== "execution" || !ids.has(a.caseId)) continue;
    const ms = resultMs(a);
    if (!Number.isFinite(ms) || ms <= 0) continue;
    const samples = times.get(a.caseId) ?? [];
    if (samples.length < 3) samples.push(ms);
    times.set(a.caseId, samples);
  }
  const medians = new Map<string, number>();
  for (const [id, samples] of times) {
    if (samples.length < minimum) continue;
    samples.sort((a, b) => a - b);
    medians.set(
      id,
      samples.length === 2
        ? (samples[0] + samples[1]) / 2
        : samples[Math.floor(samples.length / 2)],
    );
  }
  return medians;
}

export function nextOll<T extends { id: string }>(
  pool: T[],
  attempts: Attempt[],
  order: string[],
) {
  const { blocked } = practiceHistory(pool, attempts, false, order);
  const ids = new Set(pool.map((c) => c.id));
  // Round boundaries govern reviews. The rolling block above still spans rounds.
  const shown = new Set<string>();
  let newSinceReview = 0;
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    if (!ids.has(id)) continue;
    newSinceReview = shown.has(id) ? 0 : newSinceReview + 1;
    shown.add(id);
    if (shown.size === ids.size) {
      shown.clear();
      newSinceReview = 0;
    }
  }

  const eligible = pool.filter((c) => !blocked.has(c.id));
  const interval = Math.max(6, Math.ceil(pool.length / 6));
  if (newSinceReview >= interval) {
    const times = executionMedians(ids, attempts, 1);
    const ranked = [...times.entries()].sort((a, b) => b[1] - a[1]);
    const typical = ranked[Math.floor(ranked.length / 2)]?.[1];
    for (const [id, ms] of ranked.slice(0, Math.ceil(ranked.length / 10))) {
      if (ms <= typical) break;
      if (!shown.has(id)) continue;
      const review = eligible.find((c) => c.id === id);
      if (review) return review;
    }
  }
  const fresh = eligible.filter((c) => !shown.has(c.id));
  return fresh[Math.floor(Math.random() * fresh.length)];
}

export function drawCase<T extends { id: string }>(
  items: T[],
  weight: (id: string) => number,
) {
  const total = items.reduce((sum, item) => sum + weight(item.id), 0);
  if (!total) return;
  let roll = Math.random() * total;
  return items.find((item) => (roll -= weight(item.id)) < 0);
}
