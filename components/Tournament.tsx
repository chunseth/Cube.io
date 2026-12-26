import { useEffect, useRef, useState } from "react";
import {
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import {
  FewestMovesDraft,
  MultiBlindSet,
  Session,
  Solve,
} from "../domain/models";
import {
  HOUR,
  capitalizeMoves,
  completeSet,
  finishAttempt,
  multiLimit,
  prepareSet,
  readSolution,
  resizeSet,
} from "../domain/tournament";
import { nextPuzzleScramble } from "../domain/scrambles/bridge";
import { formatTime } from "../domain/statistics";
import { Button, Sheet } from "./common";
import { color, ui } from "./theme";

type ChangeDraft = (draft: Session["draft"]) => void;
const initialSet = resizeSet(2);
export function useScrambleSet(
  enabled: boolean,
  draft: Session["draft"],
  change: ChangeDraft,
) {
  const set = draft?.event === "333mbf" ? draft : initialSet;
  const [index, select] = useState(0);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [retry, retrySet] = useState(0);
  const ready = completeSet(set);
  useEffect(() => {
    if (!enabled || ready) return;
    let cancelled = false;
    setProgress(set.scrambles.filter(Boolean).length);
    setFailed(false);
    prepareSet(
      set,
      () => nextPuzzleScramble("333mbf"),
      () => cancelled,
      setProgress,
    ).then(
      (result) => {
        if (!cancelled && result) change(result);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, set, ready, retry, change]);
  const replace = () => {
    if (failed) {
      retrySet((n) => n + 1);
      return;
    }
    const scrambles = set.scrambles.slice();
    scrambles[index] = "";
    change({ ...set, scrambles });
  };
  return { set, index, select, progress, failed, ready, replace };
}

export function CubePicker({
  index,
  count,
  select,
  configure,
}: {
  index: number;
  count: number;
  select: (i: number) => void;
  configure?: () => void;
}) {
  const arrow = (step: -1 | 1) => {
    const disabled = index + step < 0 || index + step >= count;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={step === 1 ? "Next cube" : "Previous cube"}
        disabled={disabled}
        onPress={() => select(index + step)}
        style={{ padding: 10, opacity: disabled ? 0.25 : 1 }}
      >
        <Ionicons
          name={step === 1 ? "chevron-forward" : "chevron-back"}
          size={22}
          color={color.accent}
        />
      </Pressable>
    );
  };
  return (
    <View style={[ui.row, { justifyContent: "center", flexWrap: "nowrap" }]}>
      {arrow(-1)}
      <Pressable
        accessibilityRole={configure ? "button" : undefined}
        accessibilityLabel={
          configure ? "Set cube count and view scrambles" : undefined
        }
        disabled={!configure}
        onPress={configure}
        style={[
          ui.row,
          {
            minHeight: 44,
            gap: 5,
            justifyContent: "center",
            flexWrap: "nowrap",
          },
        ]}
      >
        <Text
          style={[ui.text, { color: configure ? color.accent : color.ink }]}
        >
          Cube {index + 1} of {count}
        </Text>
        {configure && (
          <Ionicons name="chevron-down" color={color.accent} size={16} />
        )}
      </Pressable>
      {arrow(1)}
    </View>
  );
}

export function SetSheet({
  set,
  apply,
  close,
  choose,
}: {
  set: MultiBlindSet;
  apply: (next: MultiBlindSet) => void;
  close: () => void;
  choose: (i: number) => void;
}) {
  const [text, setText] = useState(String(set.count));
  const count = Number(text);
  const valid = Number.isSafeInteger(count) && count >= 2;
  const [notice, notify] = useState("");
  return (
    <Sheet title="Multi-Blind" onClose={close} closeLabel="Done">
      <Text style={ui.label}>CUBES TO ATTEMPT</Text>
      <View style={ui.row}>
        <TextInput
          accessibilityLabel="Cubes to attempt"
          keyboardType="number-pad"
          selectTextOnFocus
          style={[ui.input, { flex: 1 }]}
          value={text}
          onChangeText={(v) => {
            if (/^\d*$/.test(v)) setText(v);
          }}
        />
        <Button
          title="Set count"
          disabled={!valid || count === set.count}
          onPress={() => apply(resizeSet(count, set))}
        />
      </View>
      <Text style={ui.subtitle}>
        {valid
          ? `${multiLimit(count) / 60000}-minute limit · One scramble per cube`
          : "Enter at least two cubes."}
      </Text>
      {valid && count < set.count && (
        <Text style={ui.subtitle}>
          Only the first {count} scrambles will be kept.
        </Text>
      )}
      {completeSet(set) && (
        <>
          <View style={[ui.between, { marginVertical: 16 }]}>
            <Button
              title="Copy all"
              onPress={() =>
                Clipboard.setStringAsync(
                  set.scrambles.map((s, i) => `${i + 1}. ${s}`).join("\n"),
                ).then(
                  () => notify("Scrambles copied."),
                  () => notify("Could not copy scrambles."),
                )
              }
            />
            <Button
              title="New set"
              onPress={() => apply(resizeSet(set.count))}
            />
          </View>
          {!!notice && <Text style={ui.subtitle}>{notice}</Text>}
          {set.scrambles.map((s, i) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={`Show cube ${i + 1}`}
              onPress={() => choose(i)}
              style={{
                paddingVertical: 12,
                borderTopWidth: 1,
                borderColor: color.line,
              }}
            >
              <Text style={ui.label}>CUBE {i + 1}</Text>
              <Text style={[ui.text, { lineHeight: 22 }]}>{s}</Text>
            </Pressable>
          ))}
        </>
      )}
    </Sheet>
  );
}

export function TournamentAttempt({
  draft,
  change,
  finish,
  haptics,
}: {
  draft: FewestMovesDraft | MultiBlindSet;
  change: ChangeDraft;
  finish: (result: Solve) => void;
  haptics: boolean;
}) {
  const insets = useSafeAreaInsets();
  const startedAt = draft.startedAt!;
  const limit = draft.event === "333fm" ? HOUR : multiLimit(draft.count);
  const deadline = startedAt + limit;
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, deadline - Date.now()),
  );
  const [solution, setSolution] = useState(
    draft.event === "333fm" ? draft.solution : "",
  );
  const [caps, setCaps] = useState(true);
  const written = useRef(solution);
  const [confirm, setConfirm] = useState(false);
  const finished = useRef(false);
  const warned = useRef(false);
  const submit = () => {
    if (finished.current) return;
    finished.current = true;
    Keyboard.dismiss();
    finish(
      finishAttempt(
        draft.event === "333fm"
          ? { ...draft, solution: written.current }
          : draft,
        Date.now(),
      ),
    );
    if (haptics)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      if (!left) {
        submitRef.current();
        return;
      }
      if (left <= 300000 && !warned.current) {
        warned.current = true;
        if (haptics)
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Warning,
          ).catch(() => {});
      }
      setRemaining(left);
    };
    const timer = setInterval(tick, 250);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") tick();
    });
    tick();
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [deadline, haptics]);
  useEffect(() => {
    if (draft.event !== "333fm" || draft.solution === solution) return;
    const persist = () => {
      if (!finished.current) change({ ...draft, solution: written.current });
    };
    const timer = setTimeout(persist, 250);
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") persist();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [draft, solution, change]);
  useEffect(() => {
    if (Platform.OS !== "web" || draft.event !== "333mbf") return;
    const stop = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        submitRef.current();
      }
    };
    window.addEventListener("keydown", stop);
    return () => window.removeEventListener("keydown", stop);
  }, [draft.event]);
  const clock = (
    <Text
      style={{
        fontFamily: "Digital",
        fontSize: 48,
        color: remaining <= 300000 ? color.red : color.ink,
      }}
    >
      {formatTime(Math.ceil(remaining / 1000) * 1000).split(".")[0]}
    </Text>
  );
  if (draft.event === "333mbf")
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Stop Multi-Blind attempt"
        onPressIn={Platform.OS === "web" ? undefined : submit}
        onPress={submit}
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
        }}
      >
        <Text style={ui.label}>MULTI-BLIND · {draft.count} CUBES</Text>
        {clock}
        <Text style={ui.subtitle}>Time remaining · Tap to stop</Text>
      </Pressable>
    );
  const parsed = readSolution(solution);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 20,
          paddingTop: Math.max(insets.top, 20),
          paddingBottom: Math.max(insets.bottom, 20),
          gap: 14,
          width: "100%",
          alignSelf: "center",
          maxWidth: 720,
        }}
      >
        <View style={ui.between}>
          <View>
            <Text style={ui.label}>FEWEST MOVES</Text>
            <Text style={ui.subtitle}>Time remaining</Text>
          </View>
          {clock}
        </View>
        {remaining <= 300000 && (
          <Text accessibilityLiveRegion="assertive" style={ui.error}>
            Final five minutes
          </Text>
        )}
        <View style={[ui.card, { marginBottom: 0 }]}>
          <Text style={ui.label}>SCRAMBLE</Text>
          <Text selectable style={[ui.text, { fontSize: 18, lineHeight: 28 }]}>
            {draft.scramble}
          </Text>
        </View>
        <View>
          <View style={ui.between}>
            <Text style={ui.label}>WRITTEN SOLUTION</Text>
            <Text style={ui.badge}>{parsed.moves ?? 0} moves</Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Caps lock"
            accessibilityState={{ checked: caps }}
            onPress={() => setCaps((value) => !value)}
            style={[ui.chip, { alignSelf: "flex-start", marginVertical: 6 }]}
          >
            <Text style={ui.text}>Caps lock {caps ? "on" : "off"}</Text>
          </Pressable>
          <TextInput
            multiline
            accessibilityLabel="Written solution"
            autoCapitalize={caps ? "characters" : "none"}
            autoCorrect={false}
            spellCheck={false}
            style={[
              ui.input,
              {
                minHeight: 140,
                textAlignVertical: "top",
                fontSize: 18,
                lineHeight: 27,
              },
            ]}
            placeholder="Enter your moves in order"
            placeholderTextColor={color.muted}
            value={solution}
            onChangeText={(v) => {
              if (Date.now() >= deadline || finished.current) return;
              if (caps) v = capitalizeMoves(written.current, v);
              written.current = v;
              setSolution(v);
              setConfirm(false);
            }}
          />
          {!!solution && !!parsed.error && (
            <Text style={ui.error}>{parsed.error}</Text>
          )}
          <Text style={ui.subtitle}>
            Write each move separately. Use r or Rw for a wide turn. Rotations
            count toward the 80-turn limit only. Don’t reverse the scramble.
          </Text>
        </View>
        {confirm ? (
          <View style={{ gap: 10 }}>
            <Text style={ui.text}>
              {solution.trim()
                ? "Submission ends the attempt. An incorrect solution scores DNF."
                : "End this attempt without a solution?"}
            </Text>
            <Button
              title={solution.trim() ? "Confirm submission" : "Confirm DNF"}
              onPress={submit}
            />
            <Button title="Keep working" onPress={() => setConfirm(false)} />
          </View>
        ) : (
          <Button
            title={solution.trim() ? "Submit solution" : "End as DNF"}
            onPress={() => {
              Keyboard.dismiss();
              setConfirm(true);
            }}
          />
        )}
        <Text style={ui.subtitle}>
          Your draft is saved automatically and submitted when time runs out.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
