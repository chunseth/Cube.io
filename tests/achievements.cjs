const { test } = require("node:test");
const assert = require("node:assert/strict");
const { achievementReducer, createAchievementState } =
  require("../scripts/load-domain.cjs")("achievements");
const cases = require("../content/cases.json");
const zbll = require("../content/zbll.json");
const solve = (id, timeMs, penalty = "none") => ({
  id,
  timeMs,
  penalty,
  source: "timer",
  scramble: "R U R'",
  createdAt: Number(id) || 1,
});
const session = (id = "main", solves = []) => ({
  id,
  name: id,
  event: "333",
  solves,
});
const initial = (overrides = {}) =>
  createAchievementState({
    sessions: [session()],
    activeSessionId: "main",
    achievements: {},
    learned: [],
    attempts: [],
    cases,
    preferences: {},
    custom: {},
    selected: {},
    prompts: [],
    daily: {},
    ...overrides,
  });
let now = 100;
const update = (state, fn, context) =>
  achievementReducer(state, { type: "update", fn, context, now: ++now });
const add = (state, result, id = "main") =>
  update(state, (s) => ({
    ...s,
    sessions: s.sessions.map((v) =>
      v.id === id ? { ...v, solves: [result, ...v.solves] } : v,
    ),
  }));
const penalty = (state, id, p) =>
  update(state, (s) => ({
    ...s,
    sessions: s.sessions.map((v) => ({
      ...v,
      solves: v.solves.map((r) => (r.id === id ? { ...r, penalty: p } : r)),
    })),
  }));
const dismiss = (state) => ({ ...state, banners: [], record: null });
const learn = (state, ids, origin = "learn") =>
  update(
    state,
    (s) => ({ ...s, learned: [...new Set([...s.learned, ...ids])] }),
    { learning: origin },
  );
const speedKey = (kind, n) => `global:333:${kind}:sub-${n}`;

test("a fast first solve shows only its strongest milestone and session record", () => {
  const state = add(initial(), solve("1", 9800));
  assert.deepEqual(
    state.banners.map((b) => b.text),
    ["First sub-10 solve"],
  );
  assert.deepEqual(state.record.records, [{ window: 1, timeMs: 9800 }]);
  for (const n of [30, 25, 20, 15, 12, 10])
    assert.ok(state.store.achievements[speedKey("single", n)]);
  assert.equal(add(dismiss(state), solve("2", 11000)).banners.length, 0);
});

test("every new sub-X statistic shows its banner alongside its record scroll", () => {
  for (const [window, label] of [
    [1, "solve"],
    [3, "mo3"],
    [5, "ao5"],
    [12, "ao12"],
    [100, "ao100"],
  ]) {
    const prior = Array.from({ length: window - 1 }, (_, i) =>
      solve(String(i + 1), 19000),
    );
    const state = add(
      initial({ sessions: [session("main", prior)] }),
      solve("new", 19000),
    );
    assert.deepEqual(
      state.banners.map((b) => b.text),
      [`First sub-${window === 12 ? 21.7 : window === 100 ? 23.5 : 20} ${label}`],
    );
    assert.ok(state.record.records.some((r) => r.window === window));

    const afterScroll = achievementReducer(state, {
      type: "dismiss-record",
      id: state.record.id,
    });
    assert.equal(afterScroll.record, null);
    assert.deepEqual(afterScroll.banners, state.banners);

    const afterBanner = achievementReducer(state, {
      type: "dismiss-banner",
      id: state.banners[0].id,
    });
    assert.equal(afterBanner.banners.length, 0);
    assert.deepEqual(afterBanner.record, state.record);
  }
});

test("new sessions celebrate easy records without repeating lifetime banners", () => {
  let state = dismiss(add(initial(), solve("1", 19000)));
  state = update(state, (s) => ({
    ...s,
    sessions: [...s.sessions, session("other")],
  }));
  state = add(state, solve("2", 24000), "other");
  assert.equal(state.record.sessionId, "other");
  assert.equal(state.record.records[0].timeMs, 24000);
  assert.equal(state.banners.length, 0);
});

test("record scrolls replay every improvement and ignore tied displayed times", () => {
  let state = add(initial(), solve("1", 41000));
  const firstId = state.record.id;
  state = add(state, solve("2", 40009));
  assert.notEqual(state.record.id, firstId);
  assert.equal(state.record.records[0].timeMs, 40000);
  state = dismiss(state);
  state = add(state, solve("3", 40001));
  assert.deepEqual(
    state.record.records.map((r) => r.window),
    [3],
  );
});

test("first full windows unlock mo3, ao5, ao12, ao100 session records", () => {
  for (const n of [3, 5, 12, 100]) {
    const old = Array.from({ length: n - 1 }, (_, i) =>
      solve(String(i + 1), 40000),
    );
    const state = add(
      initial({ sessions: [session("main", old)] }),
      solve("new", 40000),
    );
    assert.ok(
      state.record.records.some((r) => r.window === n),
      String(n),
    );
    assert.deepEqual(
      state.banners.map((b) => b.text),
      [
        `First sub-${n === 12 ? 49 : n === 100 ? 53 : 45} ${n === 3 ? "mo3" : "ao" + n}`,
      ],
    );
  }
});

test("+2 retracts a speed milestone immediately and it can be earned again", () => {
  let state = add(initial(), solve("1", 19000));
  assert.equal(state.banners[0].text, "First sub-20 solve");
  state = penalty(state, "1", "+2");
  assert.equal(state.store.achievements[speedKey("single", 20)], undefined);
  assert.equal(state.banners.length, 0);
  assert.equal(state.record.records[0].timeMs, 21000);
  state = add(state, solve("2", 18500));
  assert.equal(state.banners[0].text, "First sub-20 solve");
  state = penalty(state, "2", "DNF");
  assert.equal(state.store.achievements[speedKey("single", 20)], undefined);
  assert.equal(state.record, null);
  assert.equal(state.banners.length, 0);
});

test("+2 keeps a still-qualifying milestone and older valid results preserve it", () => {
  let state = penalty(add(initial(), solve("1", 17000)), "1", "+2");
  assert.ok(state.store.achievements[speedKey("single", 20)]);
  state = add(dismiss(state), solve("2", 18000));
  state = penalty(state, "2", "DNF");
  assert.ok(state.store.achievements[speedKey("single", 20)]);
  assert.equal(state.banners.length, 0);
});

test("editing an earlier solve recalculates windows and trims invalid pending records", () => {
  const old = [solve("3", 19000), solve("2", 19000), solve("1", 19000)];
  let state = initial({ sessions: [session("main", old)] });
  state = add(state, solve("4", 19000));
  state = add(state, solve("5", 19000));
  assert.equal(state.banners.at(-1).text, "First sub-20 ao5");
  state = penalty(state, "2", "+2");
  // This becomes the discarded worst solve; the average is still 19 seconds.
  assert.ok(state.store.achievements[speedKey("ao5", 20)]);
  state = penalty(state, "3", "DNF");
  state = penalty(state, "4", "DNF");
  assert.equal(state.store.achievements[speedKey("ao5", 20)], undefined);
  assert.equal(state.banners.length, 0);
  assert.equal(state.record, null);
});

test("averages compare their rounded centiseconds at the sub-X boundary", () => {
  const old = [solve("2", 20000), solve("1", 20000)];
  const state = add(
    initial({ sessions: [session("main", old)] }),
    solve("3", 19990),
  );
  assert.equal(state.store.achievements[speedKey("mo3", 20)], undefined);
  assert.equal(state.record.records.find((r) => r.window === 3).timeMs, 20000);
});

test("trainers and moved trainer attempts never earn full-solve speed milestones", () => {
  const result = solve("1", 1000);
  for (const id of ["oll-practice", "pll-practice"]) {
    const state = add(initial({ sessions: [session(id)] }), result, id);
    assert.equal(state.banners.length, 0);
    assert.ok(state.record);
    assert.equal(Object.keys(state.store.achievements).length, 0);
  }
  const state = add(
    initial({ attempts: [{ ...result, caseId: "oll-01", mode: "execution" }] }),
    result,
  );
  assert.equal(state.banners.length, 0);
  const otherEvent = initial({
    sessions: [{ ...session("other", [result]), event: "222" }],
  });
  assert.ok(otherEvent.store.achievements["global:222:single:sub-2"]);
  assert.equal(
    otherEvent.store.achievements[speedKey("single", 10)],
    undefined,
  );
});

test("lifetime averages do not combine solves across session boundaries", () => {
  const state = initial({
    sessions: [
      session("a", [solve("1", 10000), solve("2", 10000)]),
      session("b", [solve("3", 10000), solve("4", 10000)]),
    ],
  });
  assert.equal(state.store.achievements[speedKey("mo3", 15)], undefined);
});

test("loading old progress is quiet and replaces legacy trainer/per-session awards", () => {
  const state = initial({
    sessions: [
      session("main", [solve("1", 19000)]),
      session("oll-practice", [solve("2", 1000)]),
    ],
    learned: cases.filter((c) => c.type === "OLL").map((c) => c.id),
    achievements: { "oll-practice:sub-10": 1, "main:sub-20": 1 },
  });
  assert.equal(state.banners.length, 0);
  assert.equal(state.record, null);
  assert.equal(state.store.achievements["oll-practice:sub-10"], undefined);
  assert.ok(state.store.achievements[speedKey("single", 20)]);
  assert.equal(state.store.achievements[speedKey("single", 10)], undefined);
  assert.equal(learn(state, []).banners.length, 0);
});

test("learning milestones come only from explicit learning actions", () => {
  for (const type of ["OLL", "PLL"]) {
    const ids = cases.filter((c) => c.type === type).map((c) => c.id);
    assert.equal(
      learn(initial(), [ids[0]]).banners[0].text,
      `Learned 1 ${type}`,
    );
    const quiet = update(initial(), (s) => ({ ...s, learned: [ids[0]] }));
    assert.equal(quiet.banners.length, 0);
  }
});

test("setup suppresses intermediate milestones but allows one full-set banner", () => {
  for (const type of ["OLL", "PLL"]) {
    const ids = cases.filter((c) => c.type === type).map((c) => c.id);
    const partial = learn(initial(), ids.slice(0, 5), "setup");
    assert.equal(partial.banners.length, 0);
    const full = learn(partial, ids, "setup");
    assert.deepEqual(
      full.banners.map((b) => b.text),
      [`Learned ${ids.length} ${type}`],
    );
    assert.ok(full.store.achievements[`global:2-look-${type}`]);
    let reset = dismiss(full);
    reset = update(reset, (s) => ({ ...s, learned: [] }));
    assert.equal(learn(reset, ids, "setup").banners.length, 0);
  }
});

test("two-look completion requires the specific set and takes precedence over counts", () => {
  for (const type of ["OLL", "PLL"]) {
    const two = cases
      .filter((c) => c.type === type && c.twoLook)
      .map((c) => c.id);
    let state = initial({ learned: two.slice(0, -1) });
    state = learn(state, [two.at(-1)]);
    assert.deepEqual(
      state.banners.map((b) => b.text),
      [`Learned 2 Look ${type}`],
    );
    const others = cases
      .filter((c) => c.type === type && !c.twoLook)
      .slice(0, two.length)
      .map((c) => c.id);
    assert.equal(
      learn(initial(), others).store.achievements[`global:2-look-${type}`],
      undefined,
    );
  }
});

test("every requested OLL and PLL count can unlock without a notification cascade", () => {
  for (const [type, counts] of [
    ["OLL", [1, 5, 20, 29, 50, 57]],
    ["PLL", [1, 10, 21]],
  ]) {
    const ordered = cases
      .filter((c) => c.type === type)
      .sort((a, b) => Number(a.twoLook) - Number(b.twoLook));
    for (const count of counts) {
      const state = learn(
        initial({ learned: ordered.slice(0, count - 1).map((c) => c.id) }),
        [ordered[count - 1].id],
      );
      assert.deepEqual(
        state.banners.map((b) => b.text),
        [`Learned ${count} ${type}`],
      );
    }
  }
});

test("a ZBLL bulk save queues every crossed count and completed corner group, then full ZBLL", () => {
  const ids = zbll.flatMap((f) =>
    f.groups.flatMap((g) => g.cases.map((c) => c.id)),
  );
  const expected = [
    ...[1, 5, 10, 20, 50, 100, 150, 200, 250, 300, 350, 400, 450].map(
      (n) => `Learned ${n} ZBLL`,
    ),
    ...zbll.flatMap(({ family, groups }) =>
      groups.map((_, i) => `${family}${i + 1} ZBLLs learned`),
    ),
    "Great Job learning Full ZBLL!",
  ];
  let state = learn(initial(), ids, "setup");
  assert.equal(state.banners.length, 54);
  for (const text of expected) {
    assert.equal(state.banners[0].text, text);
    state = achievementReducer(state, {
      type: "dismiss-banner",
      id: state.banners[0].id,
    });
  }
  assert.equal(state.banners.length, 0);
  state = update(state, (s) => ({ ...s, learned: [] }));
  assert.equal(learn(state, ids).banners.length, 0);
});

test("ZBLL counts include distinct catalog cases and group banners require every member", () => {
  const ids = zbll[0].groups[0].cases.map((c) => c.id);
  const other = zbll[0].groups[1].cases[0].id;
  let state = initial({
    learned: [ids[0], ids[0], "oll-01", "pll-t", "zbll-retired"],
  });
  assert.equal(state.banners.length, 0);
  state = learn(state, ids.slice(1, 4));
  assert.equal(state.banners.length, 0);
  state = learn(state, [other]);
  assert.deepEqual(
    state.banners.map((b) => b.text),
    ["Learned 5 ZBLL"],
  );
  state = learn(state, ids.slice(4, -1));
  assert.deepEqual(
    state.banners.map((b) => b.text),
    ["Learned 5 ZBLL", "Learned 10 ZBLL"],
  );
  state = learn(state, [ids.at(-1)]);
  assert.deepEqual(
    state.banners.map((b) => b.text),
    ["Learned 5 ZBLL", "Learned 10 ZBLL", "U1 ZBLLs learned"],
  );
  assert.equal(initial({ learned: [...ids, other] }).banners.length, 0);
});

test("solve counts span regular sessions and exclude trainer solves", () => {
  const results = Array.from({ length: 99 }, (_, i) => solve(String(i), 60000));
  const state = add(
    initial({
      sessions: [
        session("main", results.slice(0, 50)),
        session("other", results.slice(50)),
        session("oll-practice", [solve("practice", 1000)]),
      ],
    }),
    solve("last", 60000),
  );
  assert.deepEqual(
    state.banners.map((b) => b.text),
    ["100 solves completed"],
  );
});

test("dismissed messages never replay on unrelated changes or reload", () => {
  let state = dismiss(add(initial(), solve("1", 24000)));
  state = update(state, (s) => ({ ...s, activeSessionId: "main" }));
  assert.equal(state.banners.length, 0);
  assert.equal(state.record, null);
  state = achievementReducer(state, {
    type: "load",
    store: JSON.parse(JSON.stringify(state.store)),
  });
  assert.equal(state.banners.length, 0);
  assert.equal(state.record, null);
  state = add(state, solve("2", 23000));
  assert.equal(state.banners.length, 0);
  assert.equal(state.record.records[0].timeMs, 23000);
});

const { goalsFor, eventScore, roundSize, scoredEvent } =
  require("../scripts/load-domain.cjs")("eventMilestones");
const { events, trainer } = require("../scripts/load-domain.cjs")("events");
const { benchmarks } = require("../content/eventBenchmarks.json");
const forEvent = (event, solves = []) =>
  initial({ sessions: [{ ...session("main", solves), event }] });

test("every ranked event has progressive singles and appropriate world-class round benchmarks", () => {
  for (const event of Object.keys(events)) {
    if (trainer(event)) continue;
    for (const n of event === "333mbf" ? [1] : [1, roundSize(event)]) {
      const goals = goalsFor(event, n);
      assert.ok(goals.length >= 6, event);
      assert.equal(goals.filter((g) => g.world).length, 1, event);
      assert.ok(goals.at(-1).world, event);
      assert.equal(new Set(goals.map((g) => g.key)).size, goals.length);
      for (let i = 1; i < goals.length; i++)
        assert.ok(
          event === "333mbf"
            ? goals[i].target > goals[i - 1].target
            : goals[i].target < goals[i - 1].target,
          event,
        );
      if (scoredEvent(event)) continue;
      const expected =
        event === "fto"
          ? n === 1
            ? 13.99
            : 17.11
          : benchmarks[event][n === 1 ? "single" : "average"].world;
      const ms = Math.round(expected * 1000);
      const prior = Array.from({ length: n - 1 }, (_, i) =>
        solve("prior" + i, ms),
      );
      const state = add(forEvent(event, prior), solve("last", ms));
      const goal = goals.at(-1);
      assert.ok(state.store.achievements[goal.key], event);
      assert.equal(state.banners.length, 1);
      assert.equal(state.banners[0].event, event);
      assert.equal(state.banners[0].world, true);
      assert.deepEqual(state.banners[0].keys, [goal.key]);
      assert.equal(
        add(
          forEvent(
            event,
            prior.map((s) => ({ ...s, timeMs: ms + 10 })),
          ),
          solve("last", ms + 10),
        ).store.achievements[goal.key],
        undefined,
      );
      assert.equal(
        goalsFor(event, 12).some((g) => g.world),
        false,
      );
    }
  }
});

test("event records merge within an event but rolling averages never cross sessions", () => {
  const a = {
    ...session("a", [solve("1", 600), solve("2", 600)]),
    event: "222",
  };
  const b = {
    ...session("b", [solve("3", 600), solve("4", 600)]),
    event: "222",
  };
  const base = initial({ sessions: [a, b, session("main")] });
  assert.equal(base.banners.length, 0);
  assert.ok(base.store.achievements["global:222:single:at-most-0.6"]);
  assert.equal(
    base.store.achievements["global:222:ao5:at-most-1.3"],
    undefined,
  );
  assert.equal(
    add(base, solve("repeat", 700), "b").banners.some((b) =>
      b.keys[0].includes(":single:"),
    ),
    false,
  );
  assert.equal(add(base, solve("other", 4320)).banners[0].event, "333");
  const oh = add(forEvent("333oh"), solve("oh", 7520));
  assert.equal(oh.banners[0].world, true);
  assert.equal(penalty(oh, "oh", "+2").banners.length, 0);
  assert.equal(penalty(oh, "oh", "DNF").banners.length, 0);
});

test("Fewest Moves requires a valid move count, handles score edits, DNFs and a rounded mean", () => {
  const fmc = (id, moves) => ({
    ...solve(id, 3000000),
    score: { event: "333fm", moves },
  });
  let state = add(forEvent("333fm"), solve("a", 1234));
  assert.equal(state.banners.length, 0);
  assert.equal(state.record, null);
  const edit = (state, moves) =>
    update(state, (s) => ({
      ...s,
      sessions: [{ ...s.sessions[0], solves: [fmc("a", moves)] }],
    }));
  for (const moves of [0, -1, 81, 2.4])
    assert.equal(edit(state, moves).banners.length, 0);
  state = edit(state, 19);
  assert.equal(state.banners[0].world, true);
  assert.equal(edit(state, 20).banners.length, 0);
  assert.equal(penalty(state, "a", "DNF").banners.length, 0);
  state = add(add(dismiss(state), fmc("b", 22)), fmc("c", 23));
  assert.equal(state.banners[0].world, true);
  assert.ok(state.store.achievements["global:333fm:mo3:moves-21.33"]);
  assert.equal(
    penalty(state, "b", "DNF").store.achievements[
      "global:333fm:mo3:moves-21.33"
    ],
    undefined,
  );
  assert.equal(eventScore("333fm", { ...fmc("x", 19), timeMs: 3600001 }), null);
});

test("Multi-Blind uses solved minus missed, never the timer alone", () => {
  const multi = (solved, attempted, ms = 600000) => ({
    ...solve("a", ms),
    score: { event: "333mbf", solved, attempted },
  });
  for (const invalid of [
    solve("a", 1000),
    multi(1, 2),
    multi(3, 2),
    multi(2, 5),
    multi(2, 2, 1201000),
    multi(34, 34, 3601000),
  ])
    assert.equal(add(forEvent("333mbf"), invalid).banners.length, 0);
  const state = add(forEvent("333mbf"), multi(36, 38));
  assert.equal(state.banners[0].text, "34+ points");
  assert.equal(state.banners[0].world, true);
  assert.equal(add(forEvent("333mbf"), multi(35, 38)).banners[0].world, false);
  assert.equal(penalty(state, "a", "DNF").banners.length, 0);
});

test("execution trainers have independent practice goals and no world rank", () => {
  for (const event of ["oll", "pll"]) {
    const result = solve("a", 1500);
    const attempt = {
      ...result,
      caseId: event === "oll" ? "oll-01" : "pll-ua",
      mode: "execution",
    };
    const state = add(
      initial({
        sessions: [session(event + "-practice")],
        attempts: [attempt],
      }),
      result,
      event + "-practice",
    );
    assert.equal(state.banners[0].event, event);
    assert.equal(state.banners[0].world, false);
    assert.equal(state.store.achievements[speedKey("single", 10)], undefined);
    assert.equal(
      goalsFor(event, 1).some((g) => g.world),
      false,
    );
  }
});

test("long practice windows scale each timed event's targets independently", () => {
  const { benchmarkNote } = require("../scripts/load-domain.cjs")(
    "eventMilestones",
  );
  assert.equal(
    benchmarkNote("333", 5),
    "The final target uses the top 100 worldwide cutoff for WCA PB's",
  );
  assert.match(benchmarkNote("444bf", 1), /top 22 worldwide/);
  for (const event of Object.keys(events)) {
    if (trainer(event) || scoredEvent(event)) continue;
    const round = goalsFor(event, 5);
    const twelve = goalsFor(event, 12);
    const hundred = goalsFor(event, 100);
    round.forEach((goal, i) => {
      assert.ok(goal.target < twelve[i].target, event);
      assert.ok(twelve[i].target < hundred[i].target, event);
      assert.equal(hundred[i].world, false);
    });
  }
  assert.equal(goalsFor("333", 12).at(-1).target, 633);
  assert.equal(goalsFor("333", 100).at(-1).target, 684);
});
