import { formatTime } from "../statistics";
import { Penalty, Preferences } from "../models";
export const HOLD_MS = 500;
export const GESTURE_LOCK_MS = 150;
export type TimerTouchIntent = "pending" | "hold" | "swipe";
// Count only upward travel so a diagonal drift doesn't open penalties.
export function isPenaltySwipe(dx: number, dy: number) {
  return dy < -48 && -dy >= Math.abs(dx);
}

// Once a swipe starts or a hold locks, that contact cannot change its intent.
export function timerTouchIntent(
  current: TimerTouchIntent,
  heldMs: number,
  dx: number,
  dy = 0,
): TimerTouchIntent {
  if (current !== "pending") return current;
  if (heldMs >= GESTURE_LOCK_MS) return "hold";
  if (dy < 0 && -dy >= Math.abs(dx))
    return isPenaltySwipe(dx, dy) ? "swipe" : "pending";
  return Math.hypot(dx, dy) > 28 ? "swipe" : "pending";
}
export const inspectionPenalty = (elapsed: number): Penalty =>
  elapsed >= 17000 ? "DNF" : elapsed >= 15000 ? "+2" : "none";
export type TimerPhase =
  "idle" | "holding" | "ready" | "inspection" | "running" | "result";

export function runningTime(ms: number, mode: Preferences["runningDisplay"]) {
  if (mode === "hidden") return "•••";
  const time = formatTime(ms);
  if (mode === "seconds") return time.split(".")[0];
  if (mode === "tenths") return time.slice(0, -1);
  return time;
}
export function releaseAction(
  phase: TimerPhase,
  inspectionEnabled: boolean,
  inspecting: boolean,
) {
  if (phase !== "holding" && phase !== "ready") return "ignore";
  if (inspectionEnabled && !inspecting) return "inspect";
  return phase === "ready" ? "start" : "cancel";
}
