import { AlgorithmPreview } from "../components/AlgorithmAnimation";
import { SolutionList } from "../components/SolutionList";
import { PuzzleHost } from "../components/PuzzleHost";
import { TimerSettings } from "../components/TimerSettings";
import { Guide } from "../components/Tutorial";
import {
  practiceReducer,
  practiceType,
  steps,
  targetTab,
  Tab,
  Practice,
} from "../domain/tutorial";
import type { TimerPhase } from "../domain/timer/engine";
import { activateSession } from "../domain/sessions";
import * as Orientation from "expo-screen-orientation";
import { useResponsiveLayout } from "../components/responsive";
import { useCallback, useEffect, useReducer, useState } from "react";
import {
  ActivityIndicator,
  type LayoutRectangle,
  useWindowDimensions,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Platform,
  Alert,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { ShareTechMono_400Regular } from "@expo-google-fonts/share-tech-mono/400Regular";
import { Ionicons } from "@expo/vector-icons";
import { Case, Store } from "../domain/models";
import { defaultStore, loadStore, saveStore } from "../database/repository";
import { localDate, selectDailies } from "../domain/progress";
import {
  achievementReducer,
  createAchievementState,
  UpdateStore,
} from "../domain/achievements";
import {
  AchievementBanner,
  AchievementProvider,
} from "../components/Achievements";
import { recognitionReady } from "../domain/content";
import { RecognitionScope } from "../domain/recognition";
import { formatTime, best } from "../domain/statistics";
import { SessionScreen } from "../components/Session";
import { Timer, TimerBackground } from "../components/Timer";
import { ZbllTrainer } from "../components/ZbllTrainer";
import type { ZbllSet } from "../domain/zbllTraining";
import {
  CaseImage,
  CubePreview,
  RotatingRecognitionCube,
} from "../components/CubePreview";
import { Algorithms, AlgorithmViewState } from "../components/Algorithms";
import { Recognition } from "../components/Recognition";
import { Progress } from "../components/Progress";
import { BackButton, Button, Sheet } from "../components/common";
import { color, ui } from "../components/theme";

export default function App() {
  const insets = useSafeAreaInsets();
  // Keep measuring the page while other tabs are open so the clock fits on its first frame.
  const [viewport, setViewport] = useState<LayoutRectangle>();
  const [{ store, banners, record }, dispatch] = useReducer(
    achievementReducer,
    undefined,
    () => createAchievementState(defaultStore()),
  );
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("Timer"),
    [active, setActive] = useState(false),
    [settings, setSettings] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const [experienceSetup, setExperienceSetup] = useState(false);
  const [timerBusy, setTimerBusy] = useState(false);
  const [zbllOpen, setZbllOpen] = useState(false);
  const [training, setTraining] = useState<
      | ((
          | {
              item: Case;
              mode: "execution" | "recognition";
            }
          | { item: ZbllSet; mode: "execution" }
        ) & {
          scope?: RecognitionScope;
          recognitionMode?: "full" | "two-sided";
          dailyDate?: string;
          caseStats?: boolean;
          returnToAlgorithms?: boolean;
        })
      | null
    >(null),
    [detail, setDetail] = useState<Case | undefined>();
  const [algorithmView, setAlgorithmView] = useState<AlgorithmViewState>({
    type: "OLL",
    families: [],
    pbSort: null,
  });
  const [prompt, setPrompt] = useState<{ id: string; count: number } | null>(
    null,
  );
  const [fonts] = useFonts({
    Inter: Inter_400Regular,
    Digital: ShareTechMono_400Regular,
  });
  const update = useCallback<UpdateStore>(
    (fn, context) => dispatch({ type: "update", fn, context, now: Date.now() }),
    [],
  );
  const dismissBanner = useCallback(
    (id: string) => dispatch({ type: "dismiss-banner", id }),
    [],
  );
  const dismissRecord = useCallback(
    (id: string) => dispatch({ type: "dismiss-record", id }),
    [],
  );
  const boot = () => {
    setError("");
    loadStore()
      .then((s) => {
        dispatch({ type: "load", store: selectDailies(s) });
        if (!s.preferences.tutorialSeen) setTutorial(true);
        setReady(true);
      })
      .catch(() =>
        setError(
          "Practice could not be initialized. Your saved data has not been changed. Retry to continue.",
        ),
      );
  };
  useEffect(boot, []);
  useEffect(() => {
    if (!ready || Platform.OS === "web") return;
    const lock = store.preferences.portrait;
    const request = lock
      ? Orientation.lockAsync(Orientation.OrientationLock.PORTRAIT_UP)
      : Orientation.unlockAsync();
    request.catch(() => {
      if (lock) {
        update((s) => ({
          ...s,
          preferences: { ...s.preferences, portrait: false },
        }));
        Alert.alert(
          "Portrait lock unavailable",
          "This device can’t lock its current window to portrait.",
        );
      }
    });
  }, [ready, store.preferences.portrait, update]);
  const endTutorial = () => {
    update((s) =>
      s.preferences.tutorialSeen
        ? s
        : {
            ...s,
            preferences: { ...s.preferences, tutorialSeen: true },
          },
    );
    setTutorial(false);
    setTab("Timer");
  };
  const openPractice = (type: "OLL" | "PLL") => {
    update((s) => activateSession(s, type.toLowerCase() + "-practice"));
    setTab("Timer");
  };
  useEffect(() => {
    if (ready)
      saveStore(store)
        .then(() => setError(""))
        .catch(() =>
          setError("Changes could not be saved. Keep the app open and retry."),
        );
  }, [ready, store]);
  useEffect(() => {
    if (!ready) return;
    const refresh = () => update((s) => selectDailies(s));
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      timeout = setTimeout(
        () => {
          refresh();
          schedule();
        },
        next.getTime() - Date.now() + 50,
      );
    };
    schedule();
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    return () => {
      clearTimeout(timeout);
      listener.remove();
    };
  }, [ready, update]);
  useEffect(() => {
    if (
      !training ||
      training.mode !== "execution" ||
      training.item.type === "ZBLL"
    )
      return;
    const id = training.item.id;
    const count = store.attempts.filter(
      (a) => a.caseId === id && a.mode === "execution",
    ).length;
    const key = `${id}:${count}`;
    if (
      [5, 10, 15].includes(count) &&
      !store.learned.includes(id) &&
      !store.prompts.includes(key)
    ) {
      update((s) => ({ ...s, prompts: [...s.prompts, key] }));
      setPrompt({ id, count });
    }
  }, [store.attempts, training]);
  const exit = () => {
    const returnToAlgorithms = training?.returnToAlgorithms;
    const caseToReopen = training?.item;
    setTraining(null);
    setActive(false);
    if (returnToAlgorithms && caseToReopen && caseToReopen.type !== "ZBLL") {
      setDetail(caseToReopen);
      setTab("Algorithms");
    } else setTab("Train");
  };
  const start = (
    item: Case,
    mode: "execution" | "recognition",
    scope: RecognitionScope = "single",
    recognitionMode?: "full" | "two-sided",
    dailyDate?: string,
    caseStats?: boolean,
    returnToAlgorithms?: boolean,
  ) => {
    setDetail(undefined);
    setTraining({
      item,
      mode,
      scope,
      recognitionMode,
      dailyDate,
      caseStats,
      returnToAlgorithms,
    });
  };
  if (!ready || !fonts)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: color.bg,
          alignItems: "center",
          justifyContent: "center",
          padding: 30,
        }}
      >
        {error ? (
          <>
            <Text style={ui.error}>{error}</Text>
            <Button title="Retry" onPress={boot} />
          </>
        ) : (
          <>
            <ActivityIndicator color={color.accent} />
            <Text style={[ui.subtitle, { marginTop: 16 }]}>
              Getting your practice space ready…
            </Text>
          </>
        )}
      </SafeAreaView>
    );
  const showTimer =
    !tutorial && (training ? training.mode === "execution" : tab === "Timer");
  return (
    <AchievementProvider
      banner={banners[0]}
      paused={active || timerBusy || experienceSetup || tutorial}
      dismiss={dismissBanner}
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: color.bg }}
        edges={active ? ["left", "right"] : ["top", "bottom", "left", "right"]}
      >
        {!active && !training && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: insets.bottom,
              backgroundColor: color.surface,
            }}
          />
        )}
        <PuzzleHost />
        <StatusBar style="light" hidden={active} />
        {!!error && (
          <Pressable
            onPress={() =>
              saveStore(store)
                .then(() => setError(""))
                .catch(() => {})
            }
            style={{ padding: 12 }}
          >
            <Text style={ui.error}>{error} Tap to retry.</Text>
          </Pressable>
        )}
        <View
          onLayout={(e) => setViewport(e.nativeEvent.layout)}
          style={{
            flex: 1,
            width: "100%",
            maxWidth: 1100,
            alignSelf: "center",
          }}
        >
          {/* Keep the photo mounted while the individual tab screens change. */}
          {!!store.preferences.background && (
            <TimerBackground
              name={store.preferences.background}
              opacity={
                showTimer ? (store.preferences.backgroundOpacity ?? 0.35) : 0
              }
              topInset={active ? 0 : insets.top}
            />
          )}
          {tutorial ? (
            <GuidedPractice
              exit={endTutorial}
              preferences={store.preferences}
            />
          ) : training ? (
            training.mode === "execution" ? (
              <Timer
                key={training.item.id}
                viewport={viewport}
                blocked={settings || experienceSetup || !!prompt}
                store={store}
                update={update}
                training={training.item}
                dailyDate={training.dailyDate}
                caseStats={training.caseStats}
                onExit={exit}
                onActive={setActive}
                onBusy={setTimerBusy}
                record={record}
                onRecordComplete={dismissRecord}
                onSettings={() => setSettings(true)}
              />
            ) : (
              <Recognition
                item={training.item}
                scope={training.scope}
                initialMode={training.recognitionMode}
                store={store}
                update={update}
                onExit={exit}
              />
            )
          ) : tab === "Timer" ? (
            <Timer
              key={store.activeSessionId}
              viewport={viewport}
              onLevels={() => setExperienceSetup(true)}
              onZbllTrainer={() => {
                setZbllOpen(true);
                setTab("Train");
              }}
              blocked={experienceSetup || settings}
              store={store}
              update={update}
              onExit={() => {}}
              onActive={setActive}
              onBusy={setTimerBusy}
              record={record}
              onRecordComplete={dismissRecord}
              onSettings={() => setSettings(true)}
            />
          ) : tab === "Session" ? (
            <SessionScreen store={store} update={update} />
          ) : tab === "Algorithms" ? (
            <Algorithms
              store={store}
              update={update}
              onExecution={(c) =>
                start(
                  c,
                  "execution",
                  "single",
                  undefined,
                  undefined,
                  true,
                  true,
                )
              }
              onRecognition={(c) => start(c, "recognition")}
              initialCase={detail}
              initialView={algorithmView}
              onViewChange={setAlgorithmView}
              onCloseCase={() => setDetail(undefined)}
            />
          ) : tab === "Progress" ? (
            <Progress store={store} />
          ) : zbllOpen ? (
            <ZbllTrainer
              store={store}
              update={update}
              back={() => setZbllOpen(false)}
              manageCases={(zbll) => {
                setAlgorithmView((view) => ({ ...view, zbll }));
                setDetail(undefined);
                setTab("Algorithms");
              }}
              start={(item) => setTraining({ item, mode: "execution" })}
              history={() => {
                update((s) => activateSession(s, "zbll-practice"));
                setTab("Session");
              }}
            />
          ) : (
            <Train
              openZbll={() => setZbllOpen(true)}
              openPractice={openPractice}
              store={store}
              start={start}
              update={update}
            />
          )}
        </View>
        {!tutorial && !active && !training && (
          <Tabs
            tab={tab}
            disabled={timerBusy}
            select={(t) => {
              setDetail(undefined);
              setZbllOpen(false);
              setTab(t);
              if (
                (t === "Train" || t === "Algorithms") &&
                !store.preferences.onboarding
              )
                setExperienceSetup(true);
            }}
          />
        )}
        {settings && (
          <TimerSettings
            prefs={store.preferences}
            update={update}
            close={() => setSettings(false)}
            tutorial={() => {
              setSettings(false);
              if (training) {
                setTraining(null);
                setActive(false);
              }
              setDetail(undefined);
              setTimerBusy(false);
              setTutorial(true);
            }}
            levels={() => {
              setSettings(false);
              setExperienceSetup(true);
            }}
          />
        )}
        {experienceSetup && (
          <Onboarding
            store={store}
            update={update}
            topInset={insets.top}
            onComplete={() => setExperienceSetup(false)}
          />
        )}
        {prompt && (
          <Sheet title="Feeling confident?" onClose={() => setPrompt(null)}>
            <Text style={[ui.subtitle, { marginBottom: 20 }]}>
              You’ve practiced{" "}
              {store.cases.find((c) => c.id === prompt.id)?.name} {prompt.count}{" "}
              times. Mark this case as learned?
            </Text>
            <Button
              title="Mark learned"
              onPress={() => {
                update(
                  (s) => ({
                    ...s,
                    learned: [...new Set([...s.learned, prompt.id])],
                  }),
                  { learning: "learn" },
                );
                setPrompt(null);
              }}
            />
            <View style={{ height: 10 }} />
            <Button title="Not yet" onPress={() => setPrompt(null)} />
          </Sheet>
        )}
        <AchievementBanner reserveSpace />
      </SafeAreaView>
    </AchievementProvider>
  );
}
function Tabs({
  tab,
  select,
  disabled,
  guided = false,
  target,
}: {
  tab: Tab;
  select: (tab: Tab) => void;
  disabled?: boolean;
  guided?: boolean;
  target?: Tab;
}) {
  const compact = useWindowDimensions().height < 450 && guided;
  return (
    <View
      pointerEvents={disabled ? "none" : "auto"}
      style={{
        flexDirection: "row",
        borderTopWidth: 1,
        borderColor: color.line,
        backgroundColor: color.surface,
        paddingVertical: compact ? 1 : 11,
        width: "100%",
        maxWidth: 1100,
        alignSelf: "center",
      }}
    >
      {(["Timer", "Session", "Train", "Algorithms", "Progress"] as const).map(
        (t, i) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            key={t}
            disabled={guided && target !== t}
            onPress={() => select(t)}
            style={{
              flex: 1,
              backgroundColor: target === t ? color.blue : undefined,
              borderRadius: 12,
              opacity: guided && tab !== t && target !== t ? 0.55 : 1,
              alignItems: "center",
              paddingVertical: compact ? 3 : 7,
              gap: compact ? 2 : 5,
            }}
          >
            <Ionicons
              name={
                (
                  [
                    "stopwatch-outline",
                    "list-outline",
                    "layers-outline",
                    "grid-outline",
                    "stats-chart-outline",
                  ] as const
                )[i]
              }
              size={21}
              color={tab === t || target === t ? color.accent : color.muted}
            />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontFamily: "Inter",
                fontSize: 11,
                maxWidth: "100%",
                color: tab === t || target === t ? color.ink : color.muted,
              }}
            >
              {t}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  );
}

function GuidedPractice({
  exit,
  preferences,
}: {
  exit: () => void;
  preferences: Store["preferences"];
}) {
  // Keep the real store, persistence queue and achievements outside the walkthrough.
  const [practice, dispatch] = useReducer(
    practiceReducer,
    preferences,
    (prefs): Practice => {
      const store = defaultStore();
      store.sessions[0].name = "Practice session";
      store.preferences = {
        ...store.preferences,
        holdMs: prefs.holdMs,
        haptics: prefs.haptics,
        bright: prefs.bright,
        reviewRequested: true,
      };
      return { step: "time", store };
    },
  );
  const [phase, setPhase] = useState<TimerPhase>("idle");
  const [viewport, setViewport] = useState<LayoutRectangle>();
  const { step, store } = practice;
  const tab = steps[step].tab;
  const update: UpdateStore = (change) => dispatch({ type: "update", change });
  return (
    <>
      <View
        style={{ flex: 1 }}
        onLayout={(e) => setViewport(e.nativeEvent.layout)}
      >
        {tab === "Timer" ? (
          <Timer
            key={store.activeSessionId}
            viewport={viewport}
            store={store}
            update={update}
            blocked={step !== "time" && step !== "inspect" && step !== "swipe"}
            guide={{
              step,
              phase: setPhase,
              swiped: () => dispatch({ type: "swiped" }),
            }}
            onActive={() => {}}
            onExit={() => {}}
            onSettings={() => {}}
          />
        ) : tab === "Session" ? (
          <SessionScreen
            store={store}
            update={update}
            onReview={() => dispatch({ type: "reviewed" })}
          />
        ) : tab === "Algorithms" ? (
          <Algorithms
            store={store}
            update={update}
            guided
            onExecution={() => {}}
            onRecognition={() => {}}
          />
        ) : (
          <Train
            store={store}
            update={update}
            start={() => {}}
            guide={{
              type: practiceType(store)!,
              select: (puzzle) => dispatch({ type: "trainer", puzzle }),
              back: () => dispatch({ type: "back" }),
            }}
            openPractice={(puzzle) => dispatch({ type: "open", puzzle })}
          />
        )}
      </View>
      <Guide practice={practice} phase={phase} exit={exit} />
      <Tabs
        tab={tab}
        guided
        target={targetTab(step)}
        select={(tab) => dispatch({ type: "tab", tab })}
      />
    </>
  );
}
function Train({
  guide,
  openZbll,
  openPractice,
  store,
  start,
  update,
}: {
  store: Store;
  guide?: {
    type: "OLL" | "PLL";
    select: (type: "OLL" | "PLL") => void;
    back: () => void;
  };
  openZbll?: () => void;
  openPractice: (type: "OLL" | "PLL") => void;
  start: (
    c: Case,
    mode: "execution" | "recognition",
    scope?: RecognitionScope,
    recognitionMode?: "full" | "two-sided",
    dailyDate?: string,
  ) => void;
  update: UpdateStore;
}) {
  const layout = useResponsiveLayout();
  const [dailyDetail, setDailyDetail] = useState<{
    item: Case;
    date: string;
  } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cubeTouched, setCubeTouched] = useState(false);
  const [practiceType, setPracticeType] = useState<"OLL" | "PLL" | null>(null);
  const [filter, setFilter] = useState<"OLL" | "PLL" | null>(null);
  const allLearned = (type: "OLL" | "PLL") =>
    store.cases.filter(
      (c) => c.type === type && c.setup && store.learned.includes(c.id),
    );
  const learned = (type: "OLL" | "PLL") =>
    allLearned(type).filter(
      (c) => !(store.selected[`targeted:${type}`] ?? []).includes(c.id),
    );
  if (dailyDetail) {
    const { item: detail, date } = dailyDetail;
    const learnedCase = store.learned.includes(detail.id);
    return (
      <>
        <ScrollView
          scrollEnabled={!cubeTouched}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[ui.page, layout.page]}
        >
          <View style={ui.between}>
            <BackButton onPress={() => setDailyDetail(null)} />
            <Text style={[ui.label, { marginBottom: 0 }]}>
              DAILY {detail.type}
            </Text>
          </View>
          <View style={[ui.card, { marginTop: 16 }]}>
            <Text style={ui.title}>
              {detail.type === "OLL" ? `OLL ${detail.number}` : detail.name}
            </Text>
            <Text style={[ui.subtitle, { marginTop: 4 }]}>{detail.family}</Text>
            <View style={{ alignItems: "center" }}>
              <CubePreview
                onInteractionChange={setCubeTouched}
                notation={detail.setup}
                oll={detail.type === "OLL"}
                size={Math.min(208, layout.width - layout.padding * 2 - 42)}
              />
            </View>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: learnedCase }}
              accessibilityLabel="Mark as learned"
              onPress={() =>
                update(
                  (s) => ({
                    ...s,
                    learned: s.learned.includes(detail.id)
                      ? s.learned.filter((id) => id !== detail.id)
                      : [...s.learned, detail.id],
                  }),
                  { learning: "learn" },
                )
              }
              style={[
                ui.button,
                { borderWidth: 1, borderColor: color.blue },
                learnedCase && ui.selected,
              ]}
            >
              <Text style={ui.buttonText}>
                {learnedCase ? "✓ Learned" : "Mark as learned"}
              </Text>
            </Pressable>
          </View>
          <View style={{ gap: 10 }}>
            <Button
              title="Practice execution"
              onPress={() =>
                start(detail, "execution", "single", undefined, date)
              }
            />
            <Button
              title="Practice mixed recognition"
              disabled={!recognitionReady(detail, store.cases)}
              onPress={() =>
                start(detail, "recognition", "similar", "two-sided")
              }
            />
            <Text style={ui.subtitle}>
              Quiz today's case alongside similar patterns.
            </Text>
          </View>
          <SolutionList
            daily
            item={detail}
            store={store}
            update={update}
            play={setPreview}
          />
        </ScrollView>
        {preview && (
          <Modal
            transparent
            animationType="fade"
            onRequestClose={() => setPreview(null)}
          >
            <AlgorithmPreview
              title={detail.name}
              algorithm={preview}
              type={detail.type}
              onClose={() => setPreview(null)}
            />
          </Modal>
        )}
      </>
    );
  }
  if (practiceType)
    return (
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[ui.page, layout.page]}
      >
        <BackButton
          onPress={() => {
            guide?.back();
            setPracticeType(null);
            setFilter(null);
          }}
        />
        <Text style={[ui.title, { marginTop: 20, marginBottom: 24 }]}>
          {practiceType} Trainer
        </Text>
        <View style={{ marginBottom: 20, gap: 10 }}>
          <Button
            title={"Open timer · " + practiceType + " Practice"}
            onPress={() => openPractice(practiceType)}
          />
          {!allLearned(practiceType).length && (
            <Text style={ui.subtitle}>
              Mark cases as learned in Algorithms to enable recognition and
              execution.
            </Text>
          )}
        </View>
        {(
          [
            ["Recognition Easy", "OLL", "recognition", "type"],
            ["Recognition Hard", "OLL", "recognition", "type"],
            ["Execution", "OLL", "execution", "type"],
            ["Recognition Easy", "PLL", "recognition", "type"],
            ["Recognition Hard", "PLL", "recognition", "type"],
            ["Execution", "PLL", "execution", "type"],
          ] as const
        )
          .filter(([, type]) => type === practiceType)
          .map(([label, type, mode, scope]) => {
            const cases =
              mode === "recognition"
                ? allLearned(type).filter((c) =>
                    recognitionReady(c, store.cases),
                  )
                : learned(type);
            const hasCases = cases.length > 0;
            return (
              <View key={label} style={[ui.row, { marginBottom: 10 }]}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!!guide || !hasCases}
                  onPress={() =>
                    hasCases &&
                    start(
                      cases[Math.floor(Math.random() * cases.length)],
                      mode,
                      scope,
                      label === "Recognition Easy" ? "full" : "two-sided",
                    )
                  }
                  style={[
                    ui.button,
                    { flex: 1 },
                    (!hasCases || guide) && { opacity: 0.4 },
                  ]}
                >
                  <Text style={ui.buttonText}>{label}</Text>
                </Pressable>
                {!guide && mode === "execution" && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: filter === type }}
                    onPress={() => setFilter(filter === type ? null : type)}
                    style={ui.chip}
                    accessibilityLabel={`Choose ${type} cases`}
                  >
                    <Ionicons
                      name="options-outline"
                      size={20}
                      color={color.accent}
                    />
                  </Pressable>
                )}
              </View>
            );
          })}
        {filter && (
          <View style={ui.card}>
            <Text style={ui.label}>
              {filter === "OLL" ? "OLL FAMILIES" : "PLL CASES"}
            </Text>
            <Text style={[ui.subtitle, { marginBottom: 12 }]}>
              Tap {filter === "OLL" ? "a family" : "a PLL"} to filter it out and
              hit the Execution button to begin
            </Text>
            {allLearned(filter).length === 0 && (
              <Text style={ui.subtitle}>
                Mark cases as learned in Algorithms to practice them here.
              </Text>
            )}
            <View style={ui.grid}>
              {[
                ...new Set(
                  allLearned(filter).map((c) =>
                    filter === "OLL" ? c.family : c.id,
                  ),
                ),
              ].map((key) => {
                const members = allLearned(filter).filter((c) =>
                  filter === "OLL" ? c.family === key : c.id === key,
                );
                const groupIds = store.cases
                  .filter(
                    (c) =>
                      c.type === filter &&
                      (filter === "OLL" ? c.family === key : c.id === key),
                  )
                  .map((c) => c.id);
                const blocked = store.selected[`targeted:${filter}`] ?? [];
                const excluded = members.every((c) => blocked.includes(c.id));
                const mixed =
                  !excluded && members.some((c) => blocked.includes(c.id));
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked: mixed ? "mixed" : !excluded,
                    }}
                    onPress={() =>
                      update((s) => {
                        const previous = s.selected[`targeted:${filter}`] ?? [];
                        return {
                          ...s,
                          selected: {
                            ...s.selected,
                            [`targeted:${filter}`]: excluded
                              ? previous.filter((id) => !groupIds.includes(id))
                              : [...new Set([...previous, ...groupIds])],
                          },
                        };
                      })
                    }
                    style={[
                      ui.chip,
                      {
                        backgroundColor: excluded ? "#4b2531" : "#173d33",
                        borderColor: excluded ? color.red : color.green,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        ui.text,
                        { color: excluded ? color.red : color.green },
                      ]}
                    >
                      {filter === "OLL" ? key : members[0].name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    );
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[ui.page, layout.page]}
    >
      <Text style={[ui.title, { marginBottom: 16 }]}>Train</Text>
      <View style={{ gap: 10, marginBottom: 24 }}>
        {(["OLL", "PLL", "ZBLL"] as const).map((type) =>
          type === "ZBLL" && !openZbll ? null : (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityLabel={type + " Trainer"}
              disabled={!!guide && guide.type !== type}
              onPress={() => {
                if (type === "ZBLL") return openZbll?.();
                setFilter(null);
                setPracticeType(type);
                guide?.select(type);
              }}
              style={({ pressed }) => [
                ui.button,
                {
                  flexDirection: "row",
                  gap: 16,
                  minHeight: 78,
                  ...(guide?.type === type
                    ? { borderWidth: 1, borderColor: color.accent }
                    : {}),
                  opacity:
                    guide && guide.type !== type ? 0.4 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[ui.buttonText, { fontSize: 20 }]}>
                  {type} Trainer
                </Text>
                <Text style={ui.subtitle}>
                  {type === "OLL"
                    ? "Orient the last layer"
                    : type === "PLL"
                      ? "Permute the last layer"
                      : "Execution by family or corner group"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={color.accent} />
            </Pressable>
          ),
        )}
      </View>
      {(["OLL", "PLL"] as const).map((t) => {
        const item = store.cases.find(
          (c) => c.id === store.daily[`${localDate()}:${t}`],
        );
        if (!item) return null;
        return (
          <Pressable
            key={t}
            onPress={() => {
              setDailyDetail({ item, date: localDate() });
            }}
            style={ui.card}
          >
            <View style={ui.between}>
              <Text style={ui.label}>DAILY {t}</Text>
              <Text style={ui.badge}>
                {store.learned.includes(item.id) ? "✓ Learned" : "New!"}
              </Text>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-evenly",
                gap: 8,
              }}
            >
              <CaseImage
                setup={item.setup}
                oll={t === "OLL"}
                imageId={item.imageId}
                size={104}
              />
              <RotatingRecognitionCube
                setup={item.setup}
                oll={t === "OLL"}
                size={144}
                autoRotate
              />
            </View>
            {t === "PLL" && (
              <Text style={[ui.text, { marginTop: 8 }]}>{item.name}</Text>
            )}
            <Text style={[ui.subtitle, { marginTop: 10 }]}>
              PB{" "}
              {formatTime(
                best(
                  store.attempts.filter(
                    (a) => a.caseId === item.id && a.mode === "execution",
                  ),
                ),
              )}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
function Onboarding({
  store,
  update,
  topInset,
  onComplete,
}: {
  store: Store;
  update: UpdateStore;
  topInset: number;
  onComplete: () => void;
}) {
  const layout = useResponsiveLayout();
  type StartingLevel = "starting" | "two-look" | "full";
  const initialLevel = (type: "OLL" | "PLL"): StartingLevel => {
    const group = store.cases.filter((c) => c.type === type);
    const known = new Set(store.learned);
    if (group.length > 0 && group.every((c) => known.has(c.id))) return "full";
    if (group.filter((c) => c.twoLook).every((c) => known.has(c.id)))
      return "two-look";
    return "starting";
  };
  const [levels, setLevels] = useState<Record<"OLL" | "PLL", StartingLevel>>({
    OLL: initialLevel("OLL"),
    PLL: initialLevel("PLL"),
  });
  const finish = () => {
    const known = (["OLL", "PLL"] as const).flatMap((type) => {
      const level = levels[type];
      return store.cases
        .filter(
          (c) =>
            c.type === type &&
            (level === "full" || (level === "two-look" && c.twoLook)),
        )
        .map((c) => c.id);
    });
    update(
      (s) => ({
        ...s,
        learned: [...new Set([...s.learned, ...known])],
        preferences: { ...s.preferences, onboarding: true },
      }),
      { learning: "setup" },
    );
    onComplete();
  };
  const options: { value: StartingLevel }[] = [
    { value: "starting" },
    { value: "two-look" },
    { value: "full" },
  ];
  const renderOption = (
    type: "OLL" | "PLL",
    option: (typeof options)[number],
    fullWidth = false,
  ) => {
    const selected = levels[type] === option.value;
    const example =
      option.value === "starting"
        ? null
        : store.cases.find(
            (c) =>
              c.id ===
              (type === "OLL"
                ? option.value === "two-look"
                  ? "oll-21"
                  : "oll-01"
                : option.value === "two-look"
                  ? "pll-ua"
                  : "pll-e"),
          );
    const label =
      option.value === "starting"
        ? "Just starting"
        : option.value === "two-look"
          ? "I know all 2-look " + type
          : "I know full " + type;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={() =>
          setLevels((current) => ({ ...current, [type]: option.value }))
        }
        style={[
          ui.chip,
          selected && ui.selected,
          {
            flex: fullWidth ? undefined : 1,
            minHeight: 44,
            gap: 8,
            paddingVertical: 10,
            paddingHorizontal: 8,
            alignItems: "center",
            justifyContent: "center",
          },
        ]}
      >
        {example && (
          <CaseImage
            size={78}
            imageId={example.imageId}
            setup={example.setup}
            oll={type === "OLL"}
          />
        )}
        <Text style={[ui.buttonText, { textAlign: "center" }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <Modal animationType="fade">
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            ui.page,
            layout.page,
            {
              paddingTop: Math.max(24, topInset + 12),
              maxWidth: 760,
              width: "100%",
              alignSelf: "center",
            },
          ]}
        >
          <Text style={[ui.title, { fontSize: 26, lineHeight: 32 }]}>
            Set your OLL & PLL starting point
          </Text>
          <Text style={[ui.subtitle, { marginVertical: 24 }]}>
            These choices add learned cases to Train. You can mark or remove
            individual cases in Algorithms.
          </Text>
          {(["OLL", "PLL"] as const).map((type) => (
            <View key={type} style={[ui.card, { marginBottom: 14 }]}>
              <Text style={[ui.title, { fontSize: 20, marginBottom: 8 }]}>
                Where are you with {type}?
              </Text>
              <View style={{ gap: 10 }}>
                {renderOption(type, options[0], true)}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {renderOption(type, options[1])}
                  {renderOption(type, options[2])}
                </View>
              </View>
            </View>
          ))}
          <Button title="Save levels" onPress={finish} />
          <Pressable
            accessibilityRole="button"
            onPress={onComplete}
            style={{ padding: 14, alignItems: "center" }}
          >
            <Text style={ui.text}>Cancel</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
