import { Session, Store } from "./models";
export const DEFAULT_SESSION_NAME = "Default Session";
export const SESSION_NAME_LIMIT = 50;

function nameKey(name: string) {
  return name.trim().replace(/\s+/g, " ").normalize().toLowerCase();
}

export function sessionNameSuggestion(
  sessions: Session[],
  name: string,
  editingId?: string,
): string | undefined {
  const taken = new Set(
    sessions.filter((s) => s.id !== editingId).map((s) => nameKey(s.name)),
  );
  if (!taken.has(nameKey(name))) return;

  for (let n = 2; ; n++) {
    const suffix = " " + n;
    // Leave room for the suffix without splitting a UTF-16 surrogate pair.
    const base = name
      .trim()
      .slice(0, SESSION_NAME_LIMIT - suffix.length)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd();
    const suggestion = base + suffix;
    if (!taken.has(nameKey(suggestion))) return suggestion;
  }
}

export const PRACTICE_SESSIONS = [
  { id: "oll-practice", name: "OLL Practice" },
  { id: "pll-practice", name: "PLL Practice" },
  { id: "zbll-practice", name: "ZBLL Practice" },
] as const;
export function normalizeDefaultSession(session: Session): Session {
  return session.id === "main" && ["Main", "Default 3×3"].includes(session.name)
    ? { ...session, name: DEFAULT_SESSION_NAME }
    : session;
}
export function ensurePracticeSessions(sessions: Session[]): Session[] {
  const normalized = sessions.map(normalizeDefaultSession).map((s) => ({
    ...s,
    event: s.event ?? "333",
    createdAt:
      s.createdAt ??
      (s.solves.length
        ? Math.min(...s.solves.map((x) => x.createdAt))
        : Date.now()),
  }));
  return PRACTICE_SESSIONS.reduce(
    (all, session) =>
      all.some((s) => s.id === session.id)
        ? all
        : [
            ...all,
            { ...session, solves: [], event: "333", createdAt: Date.now() },
          ],
    normalized,
  );
}

export function orderSessions(
  sessions: Session[],
  active: string,
  order: string[] = [],
) {
  const remaining = new Map(sessions.map((s) => [s.id, s]));
  const sorted: Session[] = [];
  for (const id of [active, ...order]) {
    const session = remaining.get(id);
    if (session) sorted.push(session);
    remaining.delete(id);
  }
  return sorted.concat([...remaining.values()]);
}

export function activateSession(store: Store, id: string): Store {
  if (!store.sessions.some((s) => s.id === id)) return store;
  return {
    ...store,
    activeSessionId: id,
    sessions: orderSessions(store.sessions, id),
  };
}

export function renameSession(store: Store, id: string, name: string): Store {
  return activateSession(
    {
      ...store,
      sessions: store.sessions.map((s) => (s.id === id ? { ...s, name } : s)),
    },
    id,
  );
}

export function deleteSession(store: Store, id: string): Store {
  const sessions = store.sessions.filter((s) => s.id !== id);
  if (!sessions.length || sessions.length === store.sessions.length)
    return store;
  return {
    ...store,
    sessions,
    activeSessionId:
      store.activeSessionId === id ? sessions[0].id : store.activeSessionId,
  };
}
