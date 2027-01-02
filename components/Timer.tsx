import { Ionicons } from "@expo/vector-icons";
import {
  eventOf,
  events,
  trainer,
  usesInspection,
  successfulSolves,
} from "../domain/events";
import {
  zbllHint,
  identifyZbll,
  TrainingItem,
  zbllDeck,
  zbllPracticeSet,
  zbllExecutions,
} from "../domain/zbllTraining";
import { practiceOrder } from "../domain/practice";
import { bestAverageRecord } from "../domain/progress";
import { solveTime, solveTitle } from "../domain/solveList";
import { nextPuzzleScramble } from "../domain/scrambles/bridge";
import { PuzzlePreview, EventIcon } from "./Puzzle";
import {
  CubePicker,
  SetSheet,
  TournamentAttempt,
  useScrambleSet,
} from "./Tournament";
import { multiLimit, resizeSet, scrambleText } from "../domain/tournament";
import { EventGoals, ScoreEntry } from "./EventGoals";
import { scoredEvent, scoreSummary } from "../domain/eventMilestones";
import { SessionPicker } from "./SessionPicker";
import { backgroundUri } from "./background";
import * as StoreReview from "expo-store-review";
import { useKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Platform,
  AppState,
  ScrollView,
  type LayoutRectangle,
  useWindowDimensions,
  Pressable,
  Text,
  TextInput,
  View,
  StyleSheet,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import * as Haptics from "expo-haptics";
import { setAudioModeAsync } from "expo-audio";
import * as Speech from "expo-speech";
import {
  Attempt,
  Case,
  Penalty,
  Session,
  Solve,
  Store,
  uid,
} from "../domain/models";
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
  isPenaltySwipe,
  TimerTouchIntent,
  timerTouchIntent,
} from "../domain/timer/engine";
import {
  executionSetup,
  identifyCase,
  knownPracticeSetup,
} from "../domain/content";
import { xRotationHint } from "../domain/lastLayer";
import { Button, Sheet } from "./common";
import { useResponsiveLayout } from "./responsive";
import { useCopy } from "./useCopy";
import { useDeleteSolve } from "./useDeleteSolve";

import { color, ui } from "./theme";
import { RecordScroll } from "../domain/achievements";
import {
  AchievementBanner,
  RecordTicker,
  timerBannerSpace,
} from "./Achievements";
import { guidedSwipe, type Step } from "../domain/tutorial";
type Props = {
  viewport: LayoutRectangle | undefined;
  guide?: { step: Step; phase: (p: TimerPhase) => void; swiped: () => void };
  store: Store;
  update: (fn: (s: Store) => Store) => void;
  training?: TrainingItem;
  dailyDate?: string;
  caseStats?: boolean;
  onExit: () => void;
  onActive: (v: boolean) => void;
  onBusy?: (v: boolean) => void;
  record?: RecordScroll | null;
  onRecordComplete?: (id: string) => void;
  onSettings: () => void;
  onLevels?: () => void;
  onZbllTrainer?: () => void;
  blocked?: boolean;
};
// A trip to Session or Progress should not invalidate a scramble in hand.
// Solves and case edits produce fresh references, so obsolete entries expire.
const pendingScrambles = new WeakMap<
  Store["sessions"][number],
  { moves: string; learned: string[]; cases: Case[] }
>();
const headerHeight = 56;
const scrambleTop = Math.max(headerHeight + 20, timerBannerSpace);
function ZbllHint({
  scramble,
  selected,
  order,
  custom,
}: {
  scramble: string;
  selected: Store["selected"];
  order?: Store["solutionOrder"];
  custom: Store["custom"];
}) {
  const [show, setShow] = useState(false);
  const hint = zbllHint(scramble, selected, order, custom);
  if (!hint) return null;
  if (!show)
    return (
      <Button title="Show case and solution" onPress={() => setShow(true)} />
    );
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={ui.label}>ZBLL {hint.name} · SOLUTION</Text>
      <Text selectable style={[ui.text, { lineHeight: 25, fontSize: 16 }]}>
        {hint.before && (
          <Text style={{ color: color.accent }}>{hint.before} </Text>
        )}
        {hint.moves}
        {hint.restore && (
          <Text style={{ color: color.accent }}> {hint.restore}</Text>
        )}
        {hint.after && (
          <Text style={{ color: color.accent }}> {hint.after}</Text>
        )}
      </Text>
      <Text style={[ui.subtitle, { marginTop: 8 }]}>
        Blue moves align the case or finish the solve.
      </Text>
    </View>
  );
}
function Awake() {
  // Web browsers may deny the wake lock before the user switches tabs.
  useKeepAwake(undefined, {
    suppressDeactivateWarnings: Platform.OS === "web",
  });
  return null;
}
export function TimerBackground({
  name,
  opacity,
  topInset,
}: {
  name: string;
  opacity: number;
  topInset: number;
}) {
  const { height } = useWindowDimensions();
  const source = useMemo(() => ({ uri: backgroundUri(name) }), [name]);
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
    >
      {/* Anchor the photo to the window as the tabs and top inset disappear. */}
      <Image
        source={source}
        style={{ top: -topInset, width: "100%", height, opacity }}
        resizeMode="cover"
      />
    </View>
  );
}
type PickerMode = "sessions" | "create";

export function Timer(props: Props) {
  const [picker, setPicker] = useState<PickerMode | null>(null);
  return (
    <>
      {/* Reset the clock on session changes without dismissing the picker. */}
      <SessionTimer
        key={props.training?.id ?? props.store.activeSessionId}
        {...props}
        picker={picker}
        openPicker={setPicker}
      />
      {picker && (
        <SessionPicker
          store={props.store}
          update={props.update}
          create={picker === "create"}
          guided={!!props.guide}
          close={() => setPicker(null)}
        />
      )}
    </>
  );
}

function SessionTimer({
  picker,
  openPicker,
  viewport: measuredViewport,
  guide,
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
  onZbllTrainer,
  blocked,
}: Props & {
  picker: PickerMode | null;
  openPicker: (mode: PickerMode) => void;
}) {
  const { width, windowHeight } = useResponsiveLayout();
  const viewport = measuredViewport ?? {
    width,
    height: windowHeight - 140,
  };
  const landscape = viewport.width > viewport.height * 1.35;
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
  const multi = !guide && event === "333mbf";
  const fmc = !guide && event === "333fm";
  const activeDraft =
    !guide && session.draft?.startedAt !== undefined ? session.draft : null;
  const changeDraft = useCallback(
    (draft: Session["draft"]) => {
      update((s) => ({
        ...s,
        sessions: s.sessions.map((x) =>
          x.id === session.id ? { ...x, draft } : x,
        ),
      }));
    },
    [session.id, update],
  );
  const batch = useScrambleSet(multi, session.draft, changeDraft);
  const sessionTrainer = trainer(event);
  const practiceType =
    training || sessionTrainer === "ZBLL" ? null : sessionTrainer;
  const zbll = useMemo(
    () =>
      training?.type === "ZBLL"
        ? training
        : event === "zbll"
          ? zbllPracticeSet(prefs.zbllSet, store.learned, prefs.zbllLearnedOnly)
          : undefined,
    [training, event, prefs.zbllSet, prefs.zbllLearnedOnly, store.learned],
  );
  const emptyZbll = zbll?.cases.length === 0;
  const nextZbll = useMemo(
    () =>
      zbll &&
      zbllDeck(
        zbll,
        zbll.cases.every((c) => store.learned.includes(c.id)),
      ),
    [zbll, session.id, store.learned],
  );
  const inspect = prefs.inspection && !training && usesInspection(event);
  const speakWarnings = inspect && prefs.sound;
  const compactGuide = !!guide && viewport.height < 425;
  const panelCount = compactGuide
    ? 0
    : Number(!fmc && !prefs.hidePreview) + Number(!prefs.hideStats);
  const room = landscape && panelCount > 0;
  const timerWidth = room ? "60%" : "100%";
  // The banner stays in the timer column, clear of the landscape ticker.
  const stackTop = 60;
  const panelGap = 12;
  const stackSpace = viewport.height - stackTop - 16;
  const panelHeight = room
    ? Math.max(
        0,
        Math.min(160, (stackSpace - panelGap * (panelCount - 1)) / panelCount),
      )
    : Math.min(180, Math.max(108, viewport.height * 0.23));
  const stackHeight = panelHeight * panelCount + panelGap * (panelCount - 1);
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
  const [singleScramble, setScramble] = useState("");
  const scramble = multi
    ? batch.ready
      ? batch.set.scrambles[batch.index]
      : ""
    : singleScramble;
  const [generation, setGeneration] = useState(0);
  const [rotationHint, setRotationHint] = useState<string | null>(null);
  useEffect(() => {
    if (!rotationHint || prefs.xRotationHintSeen) return;
    update((s) => ({
      ...s,
      preferences: { ...s.preferences, xRotationHintSeen: true },
    }));
  }, [rotationHint, prefs.xRotationHintSeen, update]);
  const [singleFailed, setFailed] = useState(false);
  const failed = multi ? batch.failed : singleFailed;
  const [reviewId, setReviewId] = useState("");
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<
    "batch" | "stats" | "cube" | "entry" | "actions" | null
  >(null);
  const { holdToCopy, feedback } = useCopy(scramble);
  const deletion = useDeleteSolve(update, () => {
    setSheet(null);
    setSelectedSolve(null);
    reset();
  });
  const modalOpen = !!picker || !!sheet || deletion.visible;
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
  const scopedSolves = useMemo(
    () =>
      training?.type === "ZBLL"
        ? zbllExecutions(training.cases, store.attempts)
        : undefined,
    [training, store.attempts],
  );
  const solves =
    scopedSolves ??
    (training && (caseStats || dailyStart !== null)
      ? store.attempts.filter(
          (attempt) =>
            attempt.caseId === training.id &&
            attempt.mode === "execution" &&
            (dailyStart === null ||
              dailyEnd === null ||
              (attempt.createdAt >= dailyStart &&
                attempt.createdAt < dailyEnd)),
        )
      : session.solves);
  const stats = guide ? [] : solves;
  const scores = useMemo(() => scoreSummary(event, solves), [event, solves]);
  const ao5 = ao5Summary(stats, !training && !!session.hasAo5);
  const last = solves[0];
  useEffect(() => {
    if (!speakWarnings) return;
    // Set up playback before the first warning and keep it stable across holds.
    if (Platform.OS === "ios") {
      setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: "mixWithOthers",
      }).catch(() => setError("Inspection audio may be muted in silent mode."));
    }
    return () => {
      void Speech.stop();
      if (Platform.OS === "ios")
        setAudioModeAsync({ playsInSilentMode: false }).catch(() => {});
    };
  }, [speakWarnings]);
  const cue = useCallback(() => {
    if (store.preferences.haptics)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {},
      );
  }, [store.preferences.haptics]);
  const previous = useRef("");
  const shown = useRef<string[] | null>(null);
  const nextScramble = () => {
    if (multi) {
      batch.select(0);
      setError("");
      return;
    }
    if (!training) pendingScrambles.delete(session);
    previous.current = currentScramble.current;
    // Include skipped scrambles as well as completed solves.
    if (practiceType && previous.current) {
      const item = identifyCase(previous.current, practiceType);
      if (item) {
        shown.current ??= practiceOrder(store.attempts, session.solves);
        shown.current.unshift(item.id);
      }
    }
    currentScramble.current = "";
    setRotationHint(null);
    setScramble("");
    setFailed(false);
    setGeneration((v) => v + 1);
    if (prefs.haptics) Haptics.selectionAsync().catch(() => {});
    setError("");
  };
  useEffect(() => {
    if (multi || activeDraft) return;
    let cancelled = false;
    async function generate() {
      if (nextZbll) return nextZbll(store.attempts, session.solves);
      if (training && training.type !== "ZBLL")
        return executionSetup(training, previous.current);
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
            store.attempts,
            shown.current ?? practiceOrder(store.attempts, session.solves),
          ) ?? ""
        );
      return nextPuzzleScramble(event);
    }
    setFailed(false);
    generate().then(
      (value) => {
        if (cancelled) return;
        if (!training && !nextZbll && value)
          pendingScrambles.set(session, {
            moves: value,
            learned: store.learned,
            cases: store.cases,
          });
        setRotationHint(
          !guide && (training || sessionTrainer) && !prefs.xRotationHintSeen
            ? xRotationHint(value)
            : null,
        );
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
    multi,
    !!activeDraft,
    training,
    practiceType,
    nextZbll,
    practiceType ? store.learned : null,
  ]);
  useEffect(() => {
    guide?.phase(phase);
    onActive(!!activeDraft || phase === "running");
  }, [phase, !!activeDraft]);
  const busy = !!activeDraft || (phase !== "idle" && phase !== "result");
  useEffect(() => {
    if (
      !reviewId ||
      busy ||
      blocked ||
      modalOpen ||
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
  }, [reviewId, busy, blocked, modalOpen, last, prefs.reviewRequested, update]);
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
    void Speech.stop();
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
          if (speakWarnings)
            Speech.speak(`${w} seconds`, {
              language: "en-US",
              rate: 1.1,
              useApplicationAudioSession: true,
            });
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, cue, speakWarnings]);
  const save = (solve: Solve) => {
    if (
      Platform.OS === "ios" &&
      !training &&
      !sessionTrainer &&
      solve.penalty !== "DNF" &&
      !prefs.reviewRequested &&
      successfulSolves(store) >= 99
    )
      setReviewId(solve.id);
    update((s) => {
      const caseId = zbll
        ? identifyZbll(solve.scramble)?.id
        : (training?.id ??
          (practiceType
            ? identifyCase(solve.scramble, practiceType)?.id
            : null));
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
                draft: multi ? resizeSet(batch.set.count) : undefined,
                solves: [solve, ...x.solves],
              }
            : x,
        ),
      };
    });
  };
  const startTournament = () => {
    if (
      !scramble ||
      (busy && phaseRef.current !== "ready") ||
      modalOpen ||
      blocked
    )
      return;
    const startedAt = Date.now();
    setTimerPhase("idle");
    changeDraft(
      multi
        ? { ...batch.set, startedAt }
        : { event: "333fm", startedAt, scramble, solution: "" },
    );
  };
  const swipePrompt = guidedSwipe(guide?.step);
  const down = () => {
    suppressRelease.current = false;
    const p = phaseRef.current;
    if (!currentScramble.current || blocked || modalOpen || swipePrompt) return;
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
      if ((prefs.confirmTime || scoredEvent(event)) && !training && !guide) {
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
    if (multi || fmc) {
      startTournament();
      return;
    }
    penalty.current = inspectionActive.current
      ? inspectionPenalty(performance.now() - inspectionAt.current)
      : "none";
    // Stop scheduling warnings, but let a callout already in progress finish.
    inspectionActive.current = false;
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
      modalOpen
    )
      return;
    setTimerPhase(
      inspectionActive.current ? "inspection" : last ? "result" : "idle",
    );
    if (inspectionActive.current) return;
    if (guide) {
      if (guide.step === "swipe" && x > Math.abs(y)) {
        nextScramble();
        guide.swiped();
      } else if (guide.step === "stackmat" && y >= Math.abs(x) && y > 0) {
        openEntry();
      } else if (guide.step === "penalty" && last && isPenaltySwipe(x, y)) {
        setAllowEdit(false);
        openActions(last);
      }
      return;
    }
    if (Math.abs(x) > Math.abs(y)) {
      if (x < 0 && last) {
        deletion.request(last);
      } else if (x > 0) {
        if (multi) batch.replace();
        else nextScramble();
      }
    } else if (y > 0) {
      if (!fmc) openEntry();
    } else if (last && isPenaltySwipe(x, y)) {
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
        // No hold competes with the guided swipe, so let beginners drag slowly.
        swipePrompt ? 0 : performance.now() - touchStartedAt.current,
        t.absoluteX - origin.current.x,
        t.absoluteY - origin.current.y,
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
      const result: Solve = {
        id: uid(),
        timeMs: ms,
        scramble: multi ? batch.set.scrambles[0] : scramble,
        details: multi
          ? { event: "333mbf", scrambles: batch.set.scrambles }
          : undefined,
        createdAt: Date.now(),
        source: "manual",
        penalty: "none",
      };
      save(result);
      setElapsed(ms);
      setTimerPhase("result");
      nextScramble();
      if (scoredEvent(event)) {
        setAllowEdit(true);
        openActions(result);
        return;
      }
    }
    setSheet(null);
  };
  const keyboard = useRef({ down, release, reset, swipe });
  keyboard.current = { down, release, reset, swipe };
  useEffect(() => {
    if (Platform.OS !== "web" || blocked || modalOpen || activeDraft) return;
    let pressed = false;
    function keyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (swipePrompt && e.code === swipePrompt.key) {
        e.preventDefault();
        keyboard.current.swipe(swipePrompt.x, swipePrompt.y);
        return;
      }
      if (e.code === "Escape") {
        keyboard.current.reset();
        return;
      }
      if (e.code !== "Space" || e.altKey || e.ctrlKey || e.metaKey) return;
      // Closing a preview restores focus to its button. Reserve Space for
      // timing so the same key cannot also reopen the preview on release.
      e.preventDefault();
      e.stopPropagation();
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
    window.addEventListener("keydown", keyDown, true);
    window.addEventListener("keyup", keyUp);
    return () => {
      window.removeEventListener("keydown", keyDown, true);
      window.removeEventListener("keyup", keyUp);
    };
  }, [blocked, modalOpen, guide?.step, !!activeDraft]);
  if (activeDraft)
    return (
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        <Awake />
        <TournamentAttempt
          draft={activeDraft}
          change={changeDraft}
          haptics={prefs.haptics}
          finish={(solve) => {
            save(solve);
            setTimerPhase("result");
            setAllowEdit(false);
            openActions(solve);
            nextScramble();
          }}
        />
      </View>
    );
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
      : fmc && last?.score?.event === "333fm" && last.penalty !== "DNF"
        ? String(last.score.moves)
        : fmc && !last
          ? "60:00"
          : last
            ? solveTime(last)
            : "0.00";
  const preferredSize =
    Math.min(130, viewport.width * (room && !isImmersed ? 0.12 : 0.215)) *
    (prefs.timerSize ?? 1);
  // Reserve the same space for the clock regardless of scramble wrapping.
  const clockInset = (viewport.height - preferredSize * 1.3 - 60) / 2;
  const clockTop = isImmersed ? 0 : Math.max(scrambleTop + 58, clockInset);
  const maxScrambleHeight = clockTop - scrambleTop;
  const fontSize = compactGuide
    ? Math.min(
        preferredSize,
        Math.max(28, (viewport.height - clockTop - 32) * 0.75),
      )
    : preferredSize;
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
      <View style={{ flex: 1 }} pointerEvents="box-none">
        <GestureDetector gesture={touch}>
          <View
            accessible={swipePrompt ? true : undefined}
            onAccessibilityTap={
              swipePrompt
                ? () => swipe(swipePrompt.x, swipePrompt.y)
                : undefined
            }
            accessibilityLabel={
              swipePrompt
                ? swipePrompt.action
                : inspect
                  ? "Tap to inspect, hold until green and release to start, tap to stop"
                  : "Hold until green and release to start, tap to stop"
            }
            style={StyleSheet.absoluteFill}
          />
        </GestureDetector>
        {!isImmersed && (
          <>
            <View
              style={[styles.header, { width: timerWidth }]}
              pointerEvents="box-none"
            >
              <Pressable
                disabled={!!guide}
                onPress={() => (training ? onExit() : openPicker("sessions"))}
                accessibilityRole="button"
                accessibilityLabel={
                  training ? "Back to training" : `Session: ${session.name}`
                }
                accessibilityState={{ expanded: picker === "sessions" }}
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
                  {training
                    ? `‹ ${training.name}`
                    : zbll
                      ? `${session.name} · ${zbll.id}`
                      : session.name}
                </Text>
                {!training && !guide && (
                  <Ionicons
                    name={picker === "sessions" ? "chevron-up" : "chevron-down"}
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
                  onPress={() => openPicker("create")}
                  disabled={!!guide && guide.step !== "create"}
                  style={[
                    styles.icon,
                    guide?.step === "create" && {
                      borderWidth: 1,
                      borderColor: color.accent,
                      backgroundColor: color.blue,
                      borderRadius: 14,
                    },
                    guide && guide.step !== "create" && { opacity: 0.4 },
                  ]}
                >
                  <Ionicons name="add" color={color.accent} size={26} />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Timer settings"
                disabled={!!guide}
                onPress={onSettings}
                style={[styles.icon, guide && { opacity: 0.4 }]}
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
              style={{
                marginTop: scrambleTop - headerHeight,
                maxHeight: maxScrambleHeight,
                width: timerWidth,
                flexGrow: 0,
              }}
              contentContainerStyle={{ paddingHorizontal: 18 }}
            >
              {multi && (
                <CubePicker
                  index={batch.index}
                  count={batch.set.count}
                  select={batch.select}
                  configure={() => setSheet("batch")}
                />
              )}
              {fmc && !failed ? (
                <View style={{ gap: 10, alignItems: "center" }}>
                  <Text style={[ui.subtitle, { textAlign: "center" }]}>
                    One hour to write a solution. The scramble appears when you
                    start.
                  </Text>
                  <Button
                    title={
                      scramble
                        ? "Start 60-minute attempt"
                        : "Preparing attempt…"
                    }
                    onPress={startTournament}
                    disabled={!scramble || busy}
                  />
                </View>
              ) : emptyZbll ? (
                <Button
                  title="No learned cases here · Open ZBLL Trainer"
                  onPress={() => onZbllTrainer?.()}
                />
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      failed
                        ? "Retry scramble"
                        : practiceType && !scramble
                          ? "Choose learned cases"
                          : "Expand scramble"
                    }
                    {...(scramble && !failed && !guide
                      ? holdToCopy(scramble)
                      : {})}
                    disabled={
                      guide ? !failed : !scramble && !failed && !practiceType
                    }
                    onPress={() =>
                      failed
                        ? multi
                          ? batch.replace()
                          : nextScramble()
                        : !scramble
                          ? onLevels?.()
                          : setSheet("cube")
                    }
                  >
                    <Text
                      selectable={false}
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
                        : multi && !batch.ready
                          ? `Preparing ${batch.progress} of ${batch.set.count} scrambles…`
                          : scramble ||
                            (practiceType
                              ? "Choose the " +
                                practiceType +
                                " cases you know to begin."
                              : "Preparing scramble…")}
                    </Text>
                  </Pressable>
                  {rotationHint && (
                    <Text
                      style={[
                        ui.subtitle,
                        { textAlign: "center", marginTop: 4 },
                      ]}
                    >
                      {rotationHint}
                    </Text>
                  )}
                </>
              )}
            </ScrollView>
          </>
        )}
        <View
          pointerEvents="none"
          style={[
            styles.clockZone,
            !isImmersed && {
              right: room ? "40%" : 0,
              top: clockTop,
              bottom: Math.max(
                room || !panelCount ? 4 : panelHeight + 26,
                clockInset,
              ),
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
          {swipePrompt && !!scramble && (
            <Text style={[ui.text, { color: color.accent }]}>
              {swipePrompt.label}
            </Text>
          )}
          {!isImmersed && fmc && (
            <Text style={ui.subtitle}>
              {!last
                ? "Time limit"
                : last.score?.event === "333fm" && last.penalty !== "DNF"
                  ? "Last result · moves"
                  : "Last result"}
            </Text>
          )}
          {!isImmersed && multi && (
            <Text style={ui.subtitle}>
              {batch.set.count} cubes · {multiLimit(batch.set.count) / 60000}{" "}
              minute limit
            </Text>
          )}
          {/* The hint starts below the clock without affecting its center. */}
          <View style={{ width: "100%", height: 0 }}>
            {guide &&
              !showInspection &&
              (phase === "running" ||
                phase === "ready" ||
                phase === "holding") && (
                <Text
                  style={[ui.text, styles.startHint, { color: clockColor }]}
                >
                  {phase === "running"
                    ? "Tap to stop"
                    : phase === "ready"
                      ? "Release to start"
                      : inspect
                        ? "Release to inspect"
                        : "Keep holding"}
                </Text>
              )}
            {!isImmersed &&
              !fmc &&
              !last &&
              phase === "idle" &&
              !!scramble &&
              (!guide || guide.step === "time" || guide.step === "inspect") && (
                <Text style={[ui.subtitle, styles.startHint]}>
                  {inspect
                    ? "Tap to inspect"
                    : "Hold until green, then release"}
                </Text>
              )}
          </View>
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
        {!isImmersed && !compactGuide && (
          <View
            pointerEvents="box-none"
            style={[
              styles.previewRow,
              room && {
                left: "63%",
                bottom: 16 + Math.max(0, (stackSpace - stackHeight) / 2),
                flexDirection: "column",
                gap: panelGap,
              },
            ]}
          >
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                bottom: "100%",
                left: 0,
                right: 0,
                marginBottom: 8,
              }}
            >
              {record?.sessionId === session.id && onRecordComplete && (
                <RecordTicker
                  key={record.id}
                  record={record}
                  onComplete={onRecordComplete}
                />
              )}
            </View>
            {!prefs.hidePreview && !fmc && (
              <Pressable
                disabled={!!guide || !scramble}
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
                disabled={!!guide}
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
                  {scores ? (
                    scores.map((row) => (
                      <View
                        key={row.label}
                        style={{
                          flexDirection: "row",
                          width: "100%",
                          height: scores.length === 1 ? "100%" : "50%",
                          alignItems: "center",
                        }}
                      >
                        <MiniStat label={row.label} value={row.current} />
                        <MiniStat
                          label={"Best " + row.label}
                          value={row.best}
                        />
                      </View>
                    ))
                  ) : (
                    <>
                      <MiniStat
                        label={ao5.label}
                        value={formatAverage(ao5.value)}
                      />
                      <MiniStat
                        label="Ao12"
                        value={formatAverage(average(stats, 12))}
                      />
                      <MiniStat
                        label="Ao100"
                        value={formatAverage(average(stats, 100))}
                      />
                      <MiniStat
                        label="Best Single"
                        value={formatTime(best(stats))}
                      />
                    </>
                  )}
                </View>
              </Pressable>
            )}
          </View>
        )}
        {!isImmersed && !sheet && feedback}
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
      <AchievementBanner timerWidth={timerWidth} />
      {sheet === "batch" && (
        <SetSheet
          set={batch.set}
          close={() => setSheet(null)}
          choose={(i) => {
            batch.select(i);
            setSheet(null);
          }}
          apply={(next) => {
            batch.select(0);
            changeDraft(next);
            setSheet(null);
          }}
        />
      )}
      {sheet === "cube" && (
        <Sheet
          title={training ? training.name : events[event] + " scramble"}
          overlay={feedback}
          closeLabel="Done"
          onClose={() => setSheet(null)}
        >
          {multi && (
            <CubePicker
              index={batch.index}
              count={batch.set.count}
              select={batch.select}
            />
          )}
          <View
            style={{
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 8,
            }}
          >
            {preview(Math.min(490, viewport.width - 64, windowHeight * 0.64))}
          </View>
          {(multi || rotationHint || scramble.length > 65) && (
            <Pressable {...holdToCopy(scramble)}>
              <Text
                selectable={false}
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
            </Pressable>
          )}
          {rotationHint && (
            <Text style={[ui.subtitle, { textAlign: "center", marginTop: 4 }]}>
              {rotationHint}
            </Text>
          )}
          {zbll && (
            <ZbllHint
              key={scramble}
              scramble={scramble}
              selected={store.selected}
              order={store.solutionOrder}
              custom={store.custom}
            />
          )}
          {(event.startsWith("444") ||
            event.startsWith("555") ||
            event === "666" ||
            event === "777") && (
            <Text style={[ui.subtitle, { textAlign: "center", marginTop: 12 }]}>
              Rw turns the two rightmost layers together.
              {(event === "666" || event === "777") &&
                " 3Rw turns the three rightmost layers together."}
            </Text>
          )}
          {event === "minx" && (
            <Text style={[ui.subtitle, { textAlign: "center", marginTop: 12 }]}>
              For R, hold the left layer still. For D, hold the top layer still.
              Turn the rest two clicks clockwise (++) or counterclockwise (--)
              as viewed from the right or bottom. U and U′ turn only the top
              face one click.
            </Text>
          )}
        </Sheet>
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
          {scores
            ? scores.map((row) => (
                <View key={row.label} style={styles.statRow}>
                  <Text style={styles.statLabel}>{row.label}</Text>
                  <Text style={styles.statTime}>{row.current}</Text>
                  <Text style={[styles.statTime, { color: color.accent }]}>
                    {row.best}
                  </Text>
                </View>
              ))
            : [1, 3, 5, 12, 100].map((n) => (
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
                      : formatAverage(
                          bestAverageRecord(solves, n)?.value ?? null,
                        )}
                  </Text>
                </View>
              ))}
          <EventGoals event={event} earned={store.achievements} />
        </Sheet>
      )}
      {sheet === "entry" && (
        <Sheet
          title={editSolve ? "Edit Stackmat time" : "Stackmat entry"}
          onClose={() => setSheet(null)}
        >
          <Text style={ui.subtitle}>
            {guide?.step === "stackmat"
              ? "Enter a practice time like 12.34, then tap Save time. It stays in this tutorial."
              : editSolve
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
          overlay={feedback}
          title={
            selectedSolve.details?.event === "333fm"
              ? `Fewest Moves · ${formatTime(selectedSolve.timeMs)}`
              : `Solve · ${solveTitle(selectedSolve)}`
          }
          closeLabel={
            selectedSolve.details?.event === "333fm" ? "Done" : "Cancel"
          }
          onClose={() => setSheet(null)}
        >
          {guide?.step === "penalty" && (
            <Text style={[ui.subtitle, { marginBottom: 12 }]}>
              Choose +2 to add two seconds, DNF if you didn’t finish, or No
              penalty to clear a penalty.
            </Text>
          )}
          <ScoreEntry
            solve={selectedSolve}
            event={event}
            onSave={(score, penalty) => {
              update((s) => ({
                ...s,
                sessions: s.sessions.map((x) =>
                  x.id !== session.id
                    ? x
                    : {
                        ...x,
                        solves: x.solves.map((a) =>
                          a.id === selectedSolve.id
                            ? { ...a, score, penalty }
                            : a,
                        ),
                      },
                ),
              }));
              setSheet(null);
            }}
          />
          {selectedSolve.details?.event !== "333fm" && (
            <View style={ui.grid}>
              {(["none", "+2", "DNF"] as Penalty[]).map((p) => (
                <Button
                  key={p}
                  title={p === "none" ? "No penalty" : p}
                  onPress={() => setPenalty(p)}
                />
              ))}
            </View>
          )}
          {selectedSolve.details && (
            <Text style={[ui.label, { marginTop: 20 }]}>
              {selectedSolve.details.event === "333mbf"
                ? "SCRAMBLES"
                : "SCRAMBLE"}
            </Text>
          )}
          <Pressable {...holdToCopy(scrambleText(selectedSolve))}>
            <Text
              selectable={false}
              style={[
                ui.subtitle,
                { marginTop: selectedSolve.details ? 4 : 20, marginBottom: 16 },
              ]}
            >
              {scrambleText(selectedSolve)}
            </Text>
          </Pressable>
          {!guide && (
            <Button
              title="Delete solve"
              onPress={() => deletion.request(selectedSolve)}
            />
          )}
          {allowEdit && selectedSolve.source === "manual" && (
            <Button
              title="Edit entered time"
              onPress={() => openEntry(selectedSolve)}
            />
          )}
        </Sheet>
      )}
      {deletion.panel}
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
    height: headerHeight,
  },

  clockZone: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  clock: { fontFamily: "Digital", fontSize: 78, letterSpacing: -3 },
  startHint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    textAlign: "center",
  },
});
