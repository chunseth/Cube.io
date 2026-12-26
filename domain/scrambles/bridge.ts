import type { EventId } from "../events";
type Request = { id: number; event: EventId; moves?: string; bright?: boolean };
type Send = (request: Request) => void;
let send: Send | undefined;
let sequence = 0;
const pending = new Map<
  number,
  { request: Request; resolve: (value: string) => void; reject: () => void }
>();

export function disconnect() {
  send = undefined;
  for (const task of pending.values()) task.reject();
}
export function receive(
  message: { ready?: boolean; id: number; value?: string },
  post: Send,
) {
  if (message.ready) {
    send = post;
    for (const task of pending.values()) send(task.request);
    return;
  }
  const task = pending.get(message.id);
  if (message.value) task?.resolve(message.value);
  else task?.reject();
}
export function puzzleRequest(
  event: EventId,
  moves?: string,
  bright?: boolean,
) {
  const request = { event, moves, bright, id: ++sequence };
  return new Promise<string>((resolve, reject) => {
    const done = () => {
      pending.delete(request.id);
      clearTimeout(timeout);
    };
    const fail = () => {
      done();
      reject(new Error("Puzzle engine unavailable"));
    };
    const timeout = setTimeout(fail, 30000);
    pending.set(request.id, {
      request,
      resolve: (value) => {
        done();
        resolve(value);
      },
      reject: fail,
    });
    send?.(request);
  });
}

const standardEvents: Partial<Record<EventId, EventId>> = {
  "333bf": "333",
  "333mbf": "333",
  "444bf": "444",
  "555bf": "555",
};
const upcoming = new Map<EventId, Promise<string>>();

export function nextPuzzleScramble(event: EventId) {
  const source = standardEvents[event] ?? event;
  const current = upcoming.get(source) ?? puzzleRequest(source);
  const next = puzzleRequest(source);
  upcoming.set(source, next);
  // Drop failed background requests without disturbing the current solve.
  next.catch(() => {
    if (upcoming.get(source) === next) upcoming.delete(source);
  });
  return current;
}
