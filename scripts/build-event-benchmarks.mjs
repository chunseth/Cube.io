// Offline maintenance only. Pass the WCA v2 TSV zip, never ship individual ranks.
// See docs/event-milestones.md for the snapshot, rounding and non-WCA sources.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { format } from "prettier";

const zip = process.argv[2];
if (!zip) throw Error("Pass the WCA v2 results TSV zip path");
const read = (name) =>
  execFileSync("unzip", ["-p", zip, name], {
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
  });
const snapshot = JSON.parse(read("metadata.json")).export_date;
const events = [
  "222",
  "333",
  "444",
  "555",
  "666",
  "777",
  "333oh",
  "333bf",
  "444bf",
  "555bf",
  "pyram",
  "skewb",
  "minx",
  "clock",
  "sq1",
  "333fm",
  "333mbf",
];
const benchmarks = Object.fromEntries(events.map((id) => [id, {}]));

function ladder(id, kind, results) {
  results.sort((a, b) => a - b);
  const count = results.length;
  if (!count) throw Error("Missing results for " + id);
  const rank = Math.min(100, Math.max(10, Math.floor(count / 100)));
  const multi = id === "333mbf";
  const moves = id === "333fm";
  const score = (v) =>
    multi
      ? 99 - Math.floor(v / 10000000)
      : moves && kind === "single"
        ? v
        : v / 100;
  const world = score(results[rank - 1]);
  const targets = [90, 75, 50, 25, 10, 5, 1].map((p) =>
    score(results[Math.ceil((count * p) / 100) - 1]),
  );
  // Keep the familiar Cubing.io 3×3 goals, including the original sub-30 to sub-10.
  if (id === "333") targets.push(30, 25, 20, 15, 12, 10, 9, 8, 7, 6, 5);
  // Round-number practice steps between widely spaced distribution targets.
  const landmarks = {
    222: [10, 5, 3, 1.5, 1],
    444: [60, 30],
    555: [150, 75],
    666: [240],
    777: [360, 240],
    "333oh": [40, 20, 15],
    "333bf": [300, 180, 120, 60, 30],
    "444bf": [600, 300, 180],
    "555bf": [1200, 900, 600],
    pyram: [5, 3, 2, 1.5],
    skewb: [5, 3, 2, 1.5],
    clock: [20, 15, 5, 4],
    minx: [150, 105, 45],
    sq1: [60, 40, 20, 15, 10, 8],
    "333fm": [50, 45, 35, 30, 25, 20],
    "333mbf": [5, 10, 15, 20, 25, 30],
  };
  targets.push(...(landmarks[id] ?? []));
  const goals = targets
    .map((value) => {
      if (multi || moves) return Math.round(value);
      if (id === "333" && value >= 15) {
        const step = value >= 37.5 ? 15 : 5;
        return Math.round(value / step) * step;
      }
      const step =
        value >= 600
          ? 60
          : value >= 180
            ? 30
            : value >= 60
              ? 15
              : value >= 25
                ? 5
                : value >= 5
                  ? 1
                  : value >= 2
                    ? 0.5
                    : 0.1;
      return Number((Math.round(value / step) * step).toFixed(2));
    })
    .filter((x) => (multi ? x < world : x > world));
  return {
    count,
    rank,
    goals: [...new Set(goals)].sort((a, b) => (multi ? a - b : b - a)),
    world,
  };
}
for (const kind of ["single", "average"]) {
  const rows = read("WCA_export_ranks_" + kind + ".tsv")
    .trim()
    .split("\n");
  const header = rows.shift().split("\t");
  const event = header.indexOf("event_id"),
    best = header.indexOf("best");
  const groups = new Map(events.map((id) => [id, []]));
  for (const row of rows) {
    const fields = row.split("\t");
    if (+fields[best] > 0) groups.get(fields[event])?.push(+fields[best]);
  }
  for (const [id, results] of groups) {
    if (id === "333mbf" && kind === "average") continue;
    benchmarks[id][kind] = ladder(id, kind, results);
  }
}
writeFileSync(
  "content/eventBenchmarks.json",
  await format(JSON.stringify({ snapshot, benchmarks }), { parser: "json" }),
);
