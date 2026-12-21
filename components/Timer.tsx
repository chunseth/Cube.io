import { Ionicons } from "@expo/vector-icons";
import {
  eventOf,
  events,
  trainer,
  usesInspection,
  successfulSolves,
} from "../domain/events";
import { bestAverageRecord } from "../domain/progress";
import { puzzleRequest } from "../domain/scrambles/bridge";
import { PuzzlePreview, EventIcon } from "./Puzzle";
import { SessionPicker } from "./SessionPicker";
import { backgroundUri } from "./background";
import * as StoreReview from "expo-store-review";
import { useKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  Platform,
  AppState,
  ScrollView,
  useWindowDimensions,
  Pressable,
  Text,
  TextInput,
  View,
  StyleSheet,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import * as Haptics from "expo-haptics";
import * as Speech from "expo-speech";
import { Attempt, Case, Penalty, Solve, Store, uid } from "../domain/models";
import {
  average,
  best,
  ao5Summary,
  formatTime,
  formatAverage,
  parseTime,
  resultMs,
} from "../domain/statistics";
import {
  HOLD_MS,
  runningTime,
  releaseAction,
  inspectionPenalty,
  TimerPhase,
  TimerTouchIntent,
  timerTouchIntent,
} from "../domain/timer/engine";
import {
  executionSetup,
  identifyCase,
  knownPracticeSetup,
} from "../domain/content";
import { Button, Sheet } from "./common";

import { color, ui } from "./theme";
import { RecordScroll } from "../domain/achievements";
import { RecordTicker } from "./Achievements";
type Props = {
  store: Store;
  update: (fn: (s: Store) => Store) => void;
  training?: Case;
  dailyDate?: string;
  caseStats?: boolean;
  onExit: () => void;
  onActive: (v: boolean) => void;
  onBusy?: (v: boolean) => void;
  record?: RecordScroll | null;
  onRecordComplete?: (id: string) => void;
  onSettings: () => void;
  onLevels?: () => void;
  blocked?: boolean;
};
// A trip to Session or Progress should not invalidate a scramble in hand.
// Solves and case edits produce fresh references, so obsolete entries expire.
const pendingScrambles = new WeakMap<
  Store["sessions"][number],
  { moves: string; learned: string[]; cases: Case[] }
>();
function Awake() {
  useKeepAwake();
  return null;
}
export function Timer({
  store,
  update,
  training,
  dailyDate,
  caseStats,
  onExit,
  onActive,
  onBusy,
  record,
  onRecordComplete,
  onSettings,
  onLevels,
  blocked,
}: Props) {
  const { height: windowHeight } = useWindowDimensions();
  const [viewport, setViewport] = useState({
    width: 390,
    height: windowHeight - 140,
  });
  const landscape = viewport.width > viewport.height * 1.35;
  const panelHeight = landscape
    ? Math.max(78, Math.min(160, (viewport.height - 92) / 2))
    : Math.min(180, Math.max(108, viewport.height * 0.23));
  const [cubeWidth, setCubeWidth] = useState(180);
  const session =
    store.sessions.find(
      (s) =>
        s.id ===
        (training
          ? `${training.type.toLowerCase()}-practice`
          : store.activeSessionId),
    ) ?? store.sessions[0];
  const prefs = store.preferences;
  const event = eventOf(session);
  const practiceType = training ? null : trainer(event);
  const inspect = prefs.inspection && !training && usesInspection(event);
  const panelCount = Number(!prefs.hidePreview) + Number(!prefs.hideStats);
  const room = landscape && panelCount > 0;
  const [phase, setPhase] = useState<TimerPhase>("idle");
  const phaseRef = useRef<TimerPhase>("idle");
  const setTimerPhase = (p: TimerPhase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const [elapsed, setElapsed] = useState(0),
    [inspection, setInspection] = useState(0);
  const phaseCount = prefs.phaseCount ?? 1;
  const [splits, setSplits] = useState<number[]>([]);
  const [scrambleHeight, setScrambleHeight] = useState(90);
  const [scramble, setScramble] = useState("");
  const [generation, setGeneration] = useState(0);
  const [failed, setFailed] = useState(false);
  const [reviewId, setReviewId] = useState("");
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<
    | "sessions"
    | "create"
    | "stats"
    | "cube"
    | "entry"
    | "actions"
    | "delete"
    | null
  >(null);
  const [entry, setEntry] = useState("");
  const [inputError, setInputError] = useState("");
  const [editSolve, setEditSolve] = useState<string | null>(null);
  const [selectedSolve, setSelectedSolve] = useState<Solve | null>(null);
  const [allowEdit, setAllowEdit] = useState(false);
  const startAt = useRef(0),
    inspectionAt = useRef(0),
    holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyHapticTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const inspectionActive = useRef(false),
    penalty = useRef<Penalty>("none"),
    warning = useRef(0),
    suppressRelease = useRef(false);
  const currentScramble = useRef(scramble);
  currentScramble.current = scramble;
  const dailyStart = dailyDate
    ? new Date(`${dailyDate}T00:00:00`).getTime()
    : null;
  const dailyEnd =
    dailyStart === null
      ? null
      : new Date(
          new Date(dailyStart).setDate(new Date(dailyStart).getDate() + 1),
        ).getTime();
  const solves =
    training && (caseStats || dailyStart !== null)
      ? store.attempts.filter(
          (attempt) =>
            attempt.caseId === training.id &&
            attempt.mode === "execution" &&
            (dailyStart === null ||
              dailyEnd === null ||
              (attempt.createdAt >= dailyStart &&
                attempt.createdAt < dailyEnd)),
        )
      : session.solves;
  const ao5 = ao5Summary(solves, !training && !!session.hasAo5);
  const last = solves[0];
  const cue = useCallback(() => {
    if (store.preferences.haptics)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {},
      );
  }, [store.preferences.haptics]);
  const previous = useRef("");
  const nextScramble = () => {
    if (!training) pendingScrambles.delete(session);
    previous.current = currentScramble.current;
    currentScramble.current = "";
    setScramble("");
    setFailed(false);
    setGeneration((v) => v + 1);
    if (prefs.haptics) Haptics.selectionAsync().catch(() => {});
    setError("");
  };
  useEffect(() => {
    let cancelled = false;
    async function generate() {
      if (training) return executionSetup(training, previous.current);
      const cached = pendingScrambles.get(session);
      if (
        cached &&
        (!practiceType ||
          (cached.learned === store.learned && cached.cases === store.cases))
      )
        return cached.moves;
      if (practiceType)
        return (
          knownPracticeSetup(
            store.cases.filter((c) => c.setup),
            store.learned,
            practiceType,
            previous.current,
          ) ?? ""
        );
      return puzzleRequest(event);
    }
    setFailed(false);
    generate().then(
      (value) => {
        if (cancelled) return;
        if (!training && value)
          pendingScrambles.set(session, {
            moves: value,
            learned: store.learned,
            cases: store.cases,
          });
        setScramble(value);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [
    event,
    generation,
    training,
    practiceType,
    practiceType ? store.learned : null,
  ]);
  useEffect(() => {
    onActive(phase === "running");
  }, [phase]);
  const busy = phase !== "idle" && phase !== "result";
  useEffect(() => {
    if (
      !reviewId ||
      busy ||
      blocked ||
      sheet ||
      last?.id !== reviewId ||
      last.penalty === "DNF" ||
      prefs.reviewRequested
    )
      return;
    const timeout = setTimeout(async () => {
      if (phaseRef.current !== "result" || AppState.currentState !== "active")
        return;
      try {
        if (
          (await StoreReview.isAvailableAsync()) &&
          phaseRef.current === "result" &&
          AppState.currentState === "active"
        ) {
          update((s) => ({
            ...s,
            preferences: { ...s.preferences, reviewRequested: true },
          }));
          await StoreReview.requestReview();
        }
      } catch {}
    }, 2200);
    return () => clearTimeout(timeout);
  }, [reviewId, busy, blocked, sheet, last, prefs.reviewRequested, update]);
  useEffect(() => {
    onBusy?.(busy);
    if (
      (phase === "running" || phase === "inspection") &&
      record &&
      onRecordComplete
    )
      onRecordComplete(record.id);
  }, [phase, busy, record?.id, onBusy, onRecordComplete]);
  useEffect(() => {
    return () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      readyHapticTimers.current.forEach(clearTimeout);
      onActive(false);
      onBusy?.(false);
    };
  }, []);
  const cancelHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  const cancelReadyHaptic = () => {
    readyHapticTimers.current.forEach(clearTimeout);
    readyHapticTimers.current = [];
  };
  const readyHaptic = () => {
    cancelReadyHaptic();
    if (!store.preferences.haptics) return;
    [0, 45, 90].forEach((delay) => {
      const timer = setTimeout(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }, delay);
      readyHapticTimers.current.push(timer);
    });
  };
  const reset = () => {
    cancelHold();
    cancelReadyHaptic();
    inspectionActive.current = false;
    Speech.stop();
    setTimerPhase("idle");
    setElapsed(0);
  };
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (
        state !== "active" &&
        phaseRef.current !== "idle" &&
        phaseRef.current !== "result"
      ) {
        reset();
        setError("Timer cancelled because the app left the foreground.");
      }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (phase !== "running" && !inspectionActive.current) return;
    if (phase === "running" && prefs.runningDisplay === "hidden") return;
    let frame: number;
    const tick = () => {
      const now = performance.now();
      if (phaseRef.current === "running") {
        const resolution =
          prefs.runningDisplay === "seconds"
            ? 1000
            : prefs.runningDisplay === "tenths"
              ? 100
              : 10;
        setElapsed(
          Math.floor((now - startAt.current) / resolution) * resolution,
        );
      } else if (inspectionActive.current) {
        const ms = now - inspectionAt.current;
        setInspection(Math.floor(ms / 1000) * 1000);
        const w = ms >= 12000 ? 12 : ms >= 8000 ? 8 : 0;
        if (w > warning.current) {
          warning.current = w;
          cue();
          if (store.preferences.sound)
            Speech.speak(`${w} seconds`, { language: "en-US", rate: 1.1 });
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, cue]);
  const save = (solve: Solve) => {
    if (
      Platform.OS === "ios" &&
      !training &&
      !practiceType &&
      solve.penalty !== "DNF" &&
      !prefs.reviewRequested &&
      successfulSolves(store) >= 99
    )
      setReviewId(solve.id);
    update((s) => {
      const caseId =
        training?.id ??
        (practiceType ? identifyCase(solve.scramble, practiceType)?.id : null);
      if (caseId) {
        const attempt: Attempt = {
          ...solve,
          caseId,
          mode: "execution",
        };
        return {
          ...s,
          attempts: [attempt, ...s.attempts],
          sessions: s.sessions.map((x) =>
            x.id === session.id
              ? {
                  ...x,
                  hasAo5: x.hasAo5 || x.solves.length >= 4,
                  solves: [solve, ...x.solves],
                }
              : x,
          ),
        };
      }
      return {
        ...s,
        sessions: s.sessions.map((x) =>
          x.id === session.id
            ? {
                ...x,
                hasAo5: x.hasAo5 || x.solves.length >= 4,
                solves: [solve, ...x.solves],
              }
            : x,
        ),
      };
    });
  };
  const down = () => {
    suppressRelease.current = false;
    const p = phaseRef.current;
    if (!currentScramble.current || blocked || sheet) return;
    if (p === "running") {
      const ms = performance.now() - startAt.current;
      suppressRelease.current = true;
      const duration = ms - (splits[splits.length - 1] ?? 0);
      if (splits.length < phaseCount - 1) {
        setSplits([...splits, ms]);
        if (prefs.haptics) Haptics.selectionAsync().catch(() => {});
        return;
      }
      setElapsed(ms);
      setTimerPhase("result");
      const result: Solve = {
        id: uid(),
        timeMs: ms,
        phasesMs:
          phaseCount > 1
            ? [...splits.map((t, i) => t - (splits[i - 1] ?? 0)), duration]
            : undefined,
        scramble: currentScramble.current,
        createdAt: Date.now(),
        source: "timer",
        penalty: penalty.current,
      };
      save(result);
      if (prefs.confirmTime && !training) {
        setAllowEdit(false);
        openActions(result);
      }
      nextScramble();
      return;
    }
    if (!["idle", "result", "inspection"].includes(p)) return;
    setTimerPhase("holding");
    if (inspect && !inspectionActive.current) return;
    holdTimer.current = setTimeout(() => {
      setTimerPhase("ready");
      readyHaptic();
    }, prefs.holdMs ?? HOLD_MS);
  };
  const release = () => {
    cancelHold();
    cancelReadyHaptic();
    if (suppressRelease.current) {
      suppressRelease.current = false;
      return;
    }
    const action = releaseAction(
      phaseRef.current,
      inspect,
      inspectionActive.current,
    );
    if (action === "ignore") return;
    if (action === "cancel") {
      setTimerPhase(
        inspectionActive.current ? "inspection" : last ? "result" : "idle",
      );
      return;
    }
    if (action === "inspect") {
      inspectionAt.current = performance.now();
      inspectionActive.current = true;
      warning.current = 0;
      setInspection(0);
      setTimerPhase("inspection");
      return;
    }
    penalty.current = inspectionActive.current
      ? inspectionPenalty(performance.now() - inspectionAt.current)
      : "none";
    inspectionActive.current = false;
    Speech.stop();
    setSplits([]);
    startAt.current = performance.now();
    setElapsed(0);
    setTimerPhase("running");
  };
  const openActions = (solve: Solve) => {
    setSelectedSolve(solve);
    setSheet("actions");
  };
  const openEntry = (solve?: Solve) => {
    setEditSolve(solve?.id ?? null);
    setEntry(solve ? formatTime(solve.timeMs) : "");
    setInputError("");
    setSheet("entry");
  };
  const swipe = (x: number, y: number) => {
    cancelHold();
    if (
      phaseRef.current === "running" ||
      !currentScramble.current ||
      blocked ||
      sheet
    )
      return;
    setTimerPhase(
      inspectionActive.current ? "inspection" : last ? "result" : "idle",
    );
    if (inspectionActive.current) return;
    if (Math.abs(x) > Math.abs(y)) {
      if (x < 0 && last) {
        setSelectedSolve(last);
        setSheet("delete");
      } else if (x > 0) nextScramble();
    } else if (y > 0) openEntry();
    else if (last) {
      setAllowEdit(true);
      openActions(last);
    }
  };
  // Early swipes own the contact; after 150 ms, movement cannot interrupt a hold.
  const touchIntent = useRef<TimerTouchIntent>("pending"),
    touchStartedAt = useRef(0),
    origin = useRef({ x: 0, y: 0 });
  const touch = Gesture.Manual()
    .runOnJS(true)
    .onTouchesMove((e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      touchIntent.current = timerTouchIntent(
        touchIntent.current,
        performance.now() - touchStartedAt.current,
        Math.hypot(
          t.absoluteX - origin.current.x,
          t.absoluteY - origin.current.y,
        ),
      );
      if (touchIntent.current === "swipe") {
        cancelHold();
        if (phaseRef.current === "holding" || phaseRef.current === "ready")
          setTimerPhase(
            inspectionActive.current ? "inspection" : last ? "result" : "idle",
          );
      }
    })
    .onTouchesUp((e, manager) => {
      const t = e.changedTouches[0];
      if (suppressRelease.current) {
        suppressRelease.current = false;
        manager.end();
        return;
      }
      if (touchIntent.current === "swipe" && t)
        swipe(t.absoluteX - origin.current.x, t.absoluteY - origin.current.y);
      else release();
      manager.end();
    })
    .onTouchesCancelled((_e, manager) => {
      cancelHold();
      if (phaseRef.current === "holding" || phaseRef.current === "ready")
        setTimerPhase(
          inspectionActive.current ? "inspection" : last ? "result" : "idle",
        );
      manager.fail();
    });
  // Capture the origin before the manual gesture processes movement.
  touch.onTouchesDown((e, manager) => {
    const t = e.changedTouches[0];
    if (t) origin.current = { x: t.absoluteX, y: t.absoluteY };
    touchIntent.current = "pending";
    touchStartedAt.current = performance.now();
    down();
    manager.activate();
  });
  const setPenalty = (p: Penalty) => {
    if (!selectedSolve) return;
    update((s) => ({
      ...s,
      attempts: s.attempts.map((a) =>
        a.id === selectedSolve.id ? { ...a, penalty: p } : a,
      ),
      sessions: s.sessions.map((x) =>
        x.id === session.id
          ? {
              ...x,
              solves: x.solves.map((a) =>
                a.id === selectedSolve.id ? { ...a, penalty: p } : a,
              ),
            }
          : x,
      ),
    }));
    setSheet(null);
  };
  const saveEntry = () => {
    if (!scramble && !editSolve) return;
    const ms = parseTime(entry);
    if (ms === null) {
      setInputError("Enter a time like 12.34 or 1:02.51.");
      return;
    }
    if (editSolve)
      update((s) => ({
        ...s,
        attempts: s.attempts.map((a) =>
          a.id === editSolve ? { ...a, timeMs: ms } : a,
        ),
        sessions: s.sessions.map((x) =>
          x.id === session.id
            ? {
                ...x,
                solves: x.solves.map((a) =>
                  a.id === editSolve ? { ...a, timeMs: ms } : a,
                ),
              }
            : x,
        ),
      }));
    else {
      save({
        id: uid(),
        timeMs: ms,
        scramble,
        createdAt: Date.now(),
        source: "manual",
        penalty: "none",
      });
      setElapsed(ms);
      setTimerPhase("result");
      nextScramble();
    }
    setSheet(null);
  };
  const keyboard = useRef({ down, release, reset });
  keyboard.current = { down, release, reset };
  useEffect(() => {
    if (Platform.OS !== "web" || blocked || sheet) return;
    let pressed = false;
    function keyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (e.code === "Escape") {
        keyboard.current.reset();
        return;
      }
      if (e.code !== "Space" || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (!pressed && !e.repeat) {
        pressed = true;
        keyboard.current.down();
      }
    }
    function keyUp(e: KeyboardEvent) {
      if (e.code === "Space" && pressed) {
        pressed = false;
        keyboard.current.release();
      }
    }
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
    };
  }, [blocked, sheet]);
  const showInspection = inspectionActive.current && phase !== "running";
  const isImmersed = phase === "running" || showInspection;
  const clockColor =
    phase === "holding"
      ? color.red
      : phase === "ready"
        ? color.green
        : (prefs.timerColor ??
          (phase === "running" ? color.timerRunning : color.timerIdle));
  const display = showInspection
    ? inspection >= 17000
      ? "DNF"
      : inspection >= 15000
        ? "+2"
        : String(
            prefs.inspectionUp
              ? Math.floor(inspection / 1000)
              : Math.ceil((15000 - inspection) / 1000),
          )
    : phase === "running"
      ? runningTime(elapsed, prefs.runningDisplay)
      : last
        ? formatTime(resultMs(last))
        : "0.00";
  const fontSize =
    Math.min(130, viewport.width * (room && !isImmersed ? 0.12 : 0.215)) *
    (prefs.timerSize ?? 1);
  const maxScrambleHeight = Math.max(
    58,
    Math.min(
      viewport.height * (room ? 0.34 : 0.32),
      viewport.height - (room ? 145 : panelCount ? panelHeight + 180 : 170),
    ),
  );
  const textSize =
    (scramble.length > 95 || viewport.height < 550 ? 15 : 18) *
    (prefs.scrambleSize ?? 1);
  const preview = (size: number) => (
    <PuzzlePreview
      key={scramble}
      event={event}
      notation={scramble}
      bright={prefs.bright}
      size={size}
    />
  );
  return (
    <View style={{ flex: 1 }}>
      {(prefs.keepAwake ?? true) && <Awake />}
      {!!prefs.background && (
        <Image
          source={{ uri: backgroundUri(prefs.background) }}
          style={[
            StyleSheet.absoluteFill,
            { opacity: prefs.backgroundOpacity ?? 0.35 },
          ]}
          resizeMode="cover"
        />
      )}
      <View
        style={{ flex: 1 }}
        pointerEvents="box-none"
        onLayout={(e) => setViewport(e.nativeEvent.layout)}
      >
        <GestureDetector gesture={touch}>
          <View
            accessibilityLabel={
              inspect
                ? "Tap to inspect, hold until green and release to start, tap to stop"
                : "Hold until green and release to start, tap to stop"
            }
            style={StyleSheet.absoluteFill}
          />
        </GestureDetector>
        {!isImmersed && (
          <>
            <View style={styles.header} pointerEvents="box-none">
              <Pressable
                onPress={() => (training ? onExit() : setSheet("sessions"))}
                accessibilityRole="button"
                accessibilityLabel={
                  training ? "Back to training" : `Session: ${session.name}`
                }
                accessibilityState={{ expanded: sheet === "sessions" }}
                style={[styles.sessionSelector, { flexShrink: 1 }]}
              >
                <EventIcon event={event} size={24} />
                <Text
                  numberOfLines={1}
                  style={[
                    ui.text,
                    { fontWeight: "600", lineHeight: 22, flexShrink: 1 },
                  ]}
                >
                  {training ? `‹ ${training.name}` : session.name}
                </Text>
                {!training && (
                  <Ionicons
                    name={sheet === "sessions" ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={color.ink}
                  />
                )}
                {!trainer(event) && session.name !== events[event] && (
                  <Text style={[ui.badge, { fontSize: 13 }]}>
                    {events[event]}
                  </Text>
                )}
              </Pressable>
              {!training && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="New session"
                  onPress={() => setSheet("create")}
                  style={styles.icon}
                >
                  <Ionicons name="add" color={color.accent} size={26} />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Timer settings"
                onPress={onSettings}
                style={styles.icon}
              >
                <Ionicons
                  name="settings-outline"
                  color={color.muted}
                  size={22}
                />
              </Pressable>
            </View>
            <ScrollView
              key={scramble}
              onContentSizeChange={(_, height) => setScrambleHeight(height)}
              style={{
                maxHeight: maxScrambleHeight,
                width: room ? "60%" : "100%",
                flexGrow: 0,
              }}
              contentContainerStyle={{ paddingHorizontal: 18 }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  failed
                    ? "Retry scramble"
                    : practiceType && !scramble
                      ? "Choose learned cases"
                      : "Expand scramble"
                }
                disabled={!scramble && !failed && !practiceType}
                onPress={() =>
                  failed
                    ? nextScramble()
                    : !scramble
                      ? onLevels?.()
                      : setSheet("cube")
                }
              >
                <Text
                  style={[
                    ui.text,
                    {
                      fontSize: textSize,
                      lineHeight: textSize * 1.48,
                      textAlign: "center",
                    },
                  ]}
                >
                  {failed
                    ? "Couldn’t prepare a scramble. Tap to retry."
                    : scramble ||
                      (practiceType
                        ? "Choose the " +
                          practiceType +
                          " cases you know to begin."
                        : "Preparing scramble…")}
                </Text>
              </Pressable>
            </ScrollView>
          </>
        )}
        <View
          pointerEvents="none"
          style={[
            styles.clockZone,
            !isImmersed && {
              right: room ? "40%" : 0,
              top: 58 + Math.min(maxScrambleHeight, scrambleHeight),
              bottom: room || !panelCount ? 4 : panelHeight + 26,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.4}
            style={[
              styles.clock,
              {
                color: clockColor,
                maxWidth: "94%",
                fontSize,
              },
            ]}
          >
            {prefs.smallDecimals && display.includes(".") ? (
              <>
                {display.split(".")[0]}
                <Text style={{ fontSize: fontSize * 0.62 }}>
                  .{display.split(".")[1]}
                </Text>
              </>
            ) : (
              display
            )}
          </Text>
          {phase === "running" && phaseCount > 1 && (
            <Text style={ui.subtitle}>
              Phase {splits.length + 1} of {phaseCount}
              {splits.length && prefs.runningDisplay !== "hidden"
                ? "  ·  " +
                  runningTime(splits[splits.length - 1], prefs.runningDisplay)
                : ""}
            </Text>
          )}
          {!isImmersed && !last && phase === "idle" && !!scramble && (
            <Text style={ui.subtitle}>
              {inspect ? "Tap to inspect" : "Hold until green, then release"}
            </Text>
          )}
          {showInspection && (
            <Text style={[ui.subtitle, { marginTop: 16, textAlign: "center" }]}>
              {inspection >= 15000
                ? "Inspection penalty"
                : inspection >= 12000
                  ? "12 SECONDS"
                  : inspection >= 8000
                    ? "8 SECONDS"
                    : "Inspection"}
            </Text>
          )}
        </View>
        {showInspection && (
          <Pressable
            accessibilityRole="button"
            onPress={reset}
            style={{ position: "absolute", top: 14, right: 18, padding: 14 }}
          >
            <Text style={ui.text}>Cancel inspection</Text>
          </Pressable>
        )}
        {!isImmersed && (
          <View
            pointerEvents="box-none"
            style={[
              styles.previewRow,
              room && {
                left: "63%",
                top: 56,
                bottom: 16,
                flexDirection: "column",
                justifyContent: "center",
              },
            ]}
          >
            <View
              pointerEvents="none"
              style={
                room
                  ? {
                      position: "absolute",
                      top: -48,
                      left: 0,
                      right: 0,
                      height: 40,
                    }
                  : {
                      position: "absolute",
                      bottom: "100%",
                      left: 0,
                      right: 0,
                      marginBottom: 8,
                    }
              }
            >
              {record?.sessionId === session.id && onRecordComplete && (
                <RecordTicker
                  key={record.id}
                  record={record}
                  onComplete={onRecordComplete}
                />
              )}
            </View>
            {!prefs.hidePreview && (
              <Pressable
                disabled={!scramble}
                accessibilityRole="button"
                accessibilityLabel="Expand cube state"
                onPress={() => setSheet("cube")}
                onLayout={(e) => setCubeWidth(e.nativeEvent.layout.width)}
                style={[
                  styles.previewPanel,
                  {
                    flex: room ? undefined : 3,
                    height: panelHeight,
                    alignItems: "center",
                    justifyContent: "center",
                  },
                ]}
              >
                {preview(
                  Math.max(
                    10,
                    Math.min(235, cubeWidth - 12, (panelHeight - 12) * 1.33),
                  ),
                )}
              </Pressable>
            )}
            {!prefs.hideStats && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open session statistics"
                onPress={() => setSheet("stats")}
                style={[
                  styles.previewPanel,
                  {
                    flex: room ? undefined : 2.6,
                    height: panelHeight,
                    padding: room ? 2 : 8,
                  },
                ]}
              >
                <View style={styles.compactStats}>
                  <MiniStat
                    label={ao5.label}
                    value={formatAverage(ao5.value)}
                  />
                  <MiniStat
                    label="Ao12"
                    value={formatAverage(average(solves, 12))}
                  />
                  <MiniStat
                    label="Ao100"
                    value={formatAverage(average(solves, 100))}
                  />
                  <MiniStat
                    label="Best Single"
                    value={formatTime(best(solves))}
                  />
                </View>
              </Pressable>
            )}
          </View>
        )}
        {!isImmersed && !!error && (
          <Text
            pointerEvents="none"
            style={[
              ui.error,
              {
                position: "absolute",
                bottom: panelHeight + 30,
                left: 22,
                right: 22,
              },
            ]}
          >
            {error}
          </Text>
        )}
      </View>
      {sheet === "cube" && (
        <Sheet
          title={training ? training.name : events[event] + " scramble"}
          closeLabel="Done"
          onClose={() => setSheet(null)}
        >
          <View
            style={{
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 8,
            }}
          >
            {preview(Math.min(490, viewport.width - 64, windowHeight * 0.64))}
          </View>
          {scramble.length > 65 && (
            <Text
              selectable
              style={[
                ui.text,
                {
                  textAlign: "center",
                  lineHeight: 25,
                  fontSize: 17,
                  marginTop: 12,
                },
              ]}
            >
              {scramble}
            </Text>
          )}
        </Sheet>
      )}
      {(sheet === "sessions" || sheet === "create") && (
        <SessionPicker
          store={store}
          update={update}
          create={sheet === "create"}
          close={() => setSheet(null)}
        />
      )}
      {sheet === "stats" && (
        <Sheet
          title={training ? training.name : session.name}
          closeLabel="Done"
          onClose={() => setSheet(null)}
        >
          <View style={styles.statRow}>
            {["Result", "Current", "Best"].map((label, i) => (
              <Text
                key={label}
                style={[
                  styles.statLabel,
                  { textAlign: i ? "right" : "left", color: color.muted },
                ]}
              >
                {label}
              </Text>
            ))}
          </View>
          {[1, 3, 5, 12, 100].map((n) => (
            <View key={n} style={styles.statRow}>
              <Text style={styles.statLabel}>
                {n === 1 ? "Single" : n === 3 ? "Mo3" : "Ao" + n}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.statTime}
              >
                {n === 1
                  ? formatTime(last ? resultMs(last) : null)
                  : formatAverage(average(solves, n))}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.statTime, { color: color.accent }]}
              >
                {n === 1
                  ? formatTime(best(solves))
                  : formatAverage(bestAverageRecord(solves, n)?.value ?? null)}
              </Text>
            </View>
          ))}
        </Sheet>
      )}
      {sheet === "entry" && (
        <Sheet
          title={editSolve ? "Edit Stackmat time" : "Stackmat entry"}
          onClose={() => setSheet(null)}
        >
          <Text style={ui.subtitle}>
            {editSolve
              ? "Update your manually entered time."
              : "This time belongs to the scramble currently on screen."}
          </Text>
          <TextInput
            placeholderTextColor={color.muted}
            keyboardAppearance="dark"
            accessibilityLabel="Solve time"
            showSoftInputOnFocus={false}
            style={ui.input}
            keyboardType="numbers-and-punctuation"
            placeholder="12.34 or 1:02.51"
            value={entry}
            onChangeText={setEntry}
          />
          <View style={[ui.grid, { marginBottom: 16 }]}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map(
              (key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key === "⌫" ? "Backspace" : key}
                  style={[
                    ui.button,
                    {
                      width: "30%",
                      backgroundColor: color.surface,
                      paddingVertical: 16,
                    },
                  ]}
                  onPress={() =>
                    setEntry((v) =>
                      key === "⌫"
                        ? v.slice(0, -1)
                        : v.length < 12
                          ? v + key
                          : v,
                    )
                  }
                >
                  <Text
                    style={{
                      fontFamily: "Digital",
                      fontSize: 25,
                      color: color.ink,
                    }}
                  >
                    {key}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
          <View style={[ui.row, { marginBottom: 14 }]}>
            <Button
              title="Minutes : seconds"
              onPress={() =>
                setEntry((v) => (v && !v.includes(":") ? v + ":" : v))
              }
            />
            <Button title="Clear" onPress={() => setEntry("")} />
          </View>
          {inputError ? <Text style={ui.error}>{inputError}</Text> : null}
          <Button title="Save time" onPress={saveEntry} />
        </Sheet>
      )}
      {sheet === "actions" && selectedSolve && (
        <Sheet
          title={`Solve · ${formatTime(resultMs(selectedSolve))}`}
          onClose={() => setSheet(null)}
        >
          <View style={ui.grid}>
            {(["none", "+2", "DNF"] as Penalty[]).map((p) => (
              <Button
                key={p}
                title={p === "none" ? "No penalty" : p}
                onPress={() => setPenalty(p)}
              />
            ))}
          </View>
          <Text style={[ui.subtitle, { marginTop: 20 }]}>
            {selectedSolve.scramble}
          </Text>
          <Button title="Delete solve" onPress={() => setSheet("delete")} />
          {allowEdit && selectedSolve.source === "manual" && (
            <Button
              title="Edit entered time"
              onPress={() => openEntry(selectedSolve)}
            />
          )}
        </Sheet>
      )}
      {sheet === "delete" && selectedSolve && (
        <Sheet title="Delete solve?" onClose={() => setSheet(null)}>
          <Text style={[ui.text, { marginBottom: 18 }]}>
            Remove {formatTime(resultMs(selectedSolve))} from this session?
          </Text>
          <Button
            title="Delete solve"
            onPress={() => {
              update((s) => ({
                ...s,
                attempts: s.attempts.filter((a) => a.id !== selectedSolve.id),
                sessions: s.sessions.map((x) =>
                  x.id === session.id
                    ? {
                        ...x,
                        solves: x.solves.filter(
                          (a) => a.id !== selectedSolve.id,
                        ),
                      }
                    : x,
                ),
              }));
              setSheet(null);
              reset();
            }}
          />
        </Sheet>
      )}
    </View>
  );
}
function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.miniStat}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={styles.miniValue}
      >
        {value}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.miniLabel}>
        {label}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  previewRow: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 16,
    flexDirection: "row",
    gap: 12,
  },
  previewPanel: {
    backgroundColor: color.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.line,
    overflow: "hidden",
  },
  compactStats: { flex: 1, flexDirection: "row", flexWrap: "wrap" },
  miniStat: {
    width: "50%",
    height: "50%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  miniValue: {
    fontFamily: "Digital",
    fontSize: 21,
    color: color.ink,
    textAlign: "center",
  },
  miniLabel: {
    fontFamily: "Inter",
    fontSize: 12,
    color: color.muted,
    textAlign: "center",
    marginTop: 2,
  },
  sessionSelector: {
    padding: 12,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: color.line,
    paddingVertical: 15,
  },
  statLabel: { flex: 1, fontSize: 17, fontFamily: "Inter", color: color.ink },
  statTime: {
    flex: 1,
    fontFamily: "Digital",
    fontSize: 25,
    textAlign: "right",
    color: color.ink,
  },
  header: {
    paddingHorizontal: 10,
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    height: 56,
  },

  clockZone: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  clock: { fontFamily: "Digital", fontSize: 78, letterSpacing: -3 },
});
