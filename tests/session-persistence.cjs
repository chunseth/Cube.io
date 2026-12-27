const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { DatabaseSync } = require("node:sqlite");
const { CREATE_SCHEMA } = require("../.test-build/database/schema");

function loadRepository(db, interfaceIdiom) {
  const adapter = {
    execAsync: async (sql) => db.exec(sql),
    getAllAsync: async (sql) => db.prepare(sql).all(),
    getFirstAsync: async (sql) => db.prepare(sql).get(),
    runAsync: async (sql, ...args) => db.prepare(sql).run(...args),
    withTransactionAsync: async (fn) => {
      db.exec("BEGIN");
      try {
        await fn();
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const original = Module._load;
  try {
    Module._load = function (name, ...args) {
      if (name === "react-native")
        return { Platform: { OS: "ios", constants: { interfaceIdiom } } };
      if (name === "expo-sqlite")
        return { openDatabaseAsync: async () => adapter };
      if (name === "@react-native-async-storage/async-storage")
        return { getItem: async () => null };
      return original.call(this, name, ...args);
    };
    return require("../scripts/load-domain.cjs")("../database/repository");
  } finally {
    Module._load = original;
  }
}

test("portrait lock defaults to iPhone only and respects saved preferences", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const phone = loadRepository(db, "phone");
    const tablet = loadRepository(db, "pad");
    assert.equal(phone.defaultStore().preferences.portrait, true);
    assert.equal(tablet.defaultStore().preferences.portrait, false);

    const store = await phone.loadStore();
    // Older installs may have settings but no saved orientation choice.
    await phone.saveStore({ ...store, preferences: { haptics: false } });
    const restored = await phone.loadStore();
    assert.equal(restored.preferences.portrait, true);
    assert.equal(restored.preferences.haptics, false);
    assert.equal((await tablet.loadStore()).preferences.portrait, false);

    for (const [repository, portrait] of [
      [phone, false],
      [tablet, true],
    ]) {
      await repository.saveStore({
        ...store,
        preferences: { ...store.preferences, portrait },
      });
      assert.equal(
        (await repository.loadStore()).preferences.portrait,
        portrait,
      );
    }
  } finally {
    db.close();
  }
});

test("existing SQLite data migrates, comments survive restart, and solves move in either session order", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(CREATE_SCHEMA);
  db.prepare("INSERT INTO sessions(id,name) VALUES(?,?)").run(
    "main",
    "Default Session",
  );
  db.prepare("INSERT INTO solves VALUES(?,?,?,?,?,?,?)").run(
    "solve",
    "main",
    10000,
    "R U R'",
    "none",
    "timer",
    1000,
  );
  db.prepare("INSERT INTO app_state VALUES(1,?)").run(
    JSON.stringify({ activeSessionId: "main" }),
  );
  const repository = loadRepository(db, "phone");
  const { moveSolve } = require("../scripts/load-domain.cjs")("solveList");
  try {
    let store = await repository.loadStore();
    assert.equal(store.sessions[0].createdAt, 1000);
    const { activateSession } = require("../scripts/load-domain.cjs")(
      "sessions",
    );
    store = activateSession(
      activateSession(store, "pll-practice"),
      "oll-practice",
    );
    await repository.saveStore(store);
    store = await repository.loadStore();
    assert.deepEqual(
      store.sessions.map((s) => s.id),
      ["oll-practice", "pll-practice", "main", "zbll-practice"],
    );
    assert.equal(store.activeSessionId, "oll-practice");
    const draft = {
      event: "333mbf",
      count: 2,
      scrambles: ["L2 U", "D2 F"],
      startedAt: 1234,
    };
    const details = {
      event: "333mbf",
      scrambles: ["R", "U", "L", "D", "B", "F", "R2", "U2", "L2"],
    };
    store = {
      ...store,
      sessions: store.sessions.map((s) => ({
        ...s,
        draft: s.id === "main" ? draft : undefined,
        solves: s.solves.map((x) => ({
          ...x,
          details,
          comment: "Saved comment",
          phasesMs: [4200, 5800],
          score: { event: "333mbf", solved: 8, attempted: 9 },
          penalty: "+2",
        })),
      })),
    };
    await repository.saveStore(store);
    store = moveSolve(store, "solve", "pll-practice");
    await repository.saveStore(store);
    store = await repository.loadStore();
    assert.equal(store.sessions.find((s) => s.id === "main").solves.length, 0);
    assert.deepEqual(
      store.sessions.find((s) => s.id === "pll-practice").solves[0].phasesMs,
      [4200, 5800],
    );
    assert.equal(
      store.sessions.find((s) => s.id === "pll-practice").solves[0].comment,
      "Saved comment",
    );
    store = moveSolve(store, "solve", "main");
    await repository.saveStore(store);
    store = await repository.loadStore();
    assert.deepEqual(
      store.sessions.find((s) => s.id === "main").solves[0].score,
      { event: "333mbf", solved: 8, attempted: 9 },
    );
    const main = store.sessions.find((s) => s.id === "main");
    assert.deepEqual(main.draft, draft);
    assert.deepEqual(main.solves[0].details, details);
    assert.equal(
      store.sessions.find((s) => s.id === "main").solves[0].penalty,
      "+2",
    );
    assert.equal(
      store.sessions.find((s) => s.id === "pll-practice").solves.length,
      0,
    );
    const written = { event: "333fm", solution: "F R' U2" };
    const writing = { ...written, startedAt: 1235, scramble: "D L2" };
    store = {
      ...store,
      sessions: store.sessions.map((s) =>
        s.id === "main"
          ? {
              ...s,
              event: "333fm",
              draft: writing,
              solves: [{ ...s.solves[0], score: undefined, details: written }],
            }
          : s,
      ),
    };
    await repository.saveStore(store);
    store = await repository.loadStore();
    const fmc = store.sessions.find((s) => s.id === "main");
    assert.deepEqual(fmc.draft, writing);
    assert.deepEqual(fmc.solves[0].details, written);
    store = {
      ...store,
      sessions: store.sessions.map((s) => ({
        ...s,
        draft: undefined,
        solves: [],
      })),
    };
    await repository.saveStore(store);
    assert.equal(
      (await repository.loadStore()).sessions.find((s) => s.id === "main")
        .draft,
      undefined,
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM solves").get().count,
      0,
    );
  } finally {
    db.close();
  }
});
