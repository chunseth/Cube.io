import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, Sheet } from "./common";
import { color, ui } from "./theme";
import { EventIcon } from "./Puzzle";
import { formatTime } from "../domain/statistics";
import { Preferences } from "../domain/models";

export const lessons = [
  [
    "Time a solve",
    "Timer",
    "Hold the clock until it turns green. Lift your finger to start and tap anywhere to stop. Try it below without saving a solve.",
  ],
  [
    "Timer shortcuts",
    "Timer",
    "Swipe right on the clock for a new scramble, or left to delete the last solve. Swipe up to change a penalty and down to enter a time manually. Tap the puzzle to enlarge it.",
  ],
  [
    "Inspect your puzzle",
    "Timer",
    "Turn on 15-second inspection in Timer settings. Tap once to start the countdown. Hold until green and release before time runs out. At 15 seconds you get +2. At 17 seconds you get a DNF.",
  ],
  [
    "Start a session",
    "Timer",
    "Tap + beside the session name, pick an event, and give the session a name. Tap Create session to start timing. Your most recent session moves to the top.",
  ],
  [
    "Find your solves",
    "Session",
    "Tap the session name here to switch events. Tap a time to add a comment, change a penalty or share the scramble. On Timer, tap the statistics panel to compare current and best averages.",
  ],
  [
    "Practice the last layer",
    "Train",
    "In Train, open OLL Trainer or PLL Trainer and tap Open timer. You can also choose OLL Practice or PLL Practice from the session list, or create a separate trainer session with +.",
  ],
  [
    "Choose your cases",
    "Algorithms",
    "Mark cases you know in Algorithms. The trainers use those cases for recognition and execution. Choose your OLL and PLL levels next to fill in your learned sets.",
  ],
] as const;

function Demo({ hold }: { hold: number }) {
  const [phase, setPhase] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const start = useRef(0);
  const stop = useRef(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);
  useEffect(() => {
    if (phase !== "running") return;
    const tick = setInterval(
      () => setElapsed(performance.now() - start.current),
      33,
    );
    return () => clearInterval(tick);
  }, [phase]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Practice timer"
      style={{
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: color.bg,
        borderRadius: 16,
        minHeight: 136,
      }}
      onPressIn={() => {
        stop.current = phase === "running";
        if (stop.current) {
          setElapsed(performance.now() - start.current);
          setPhase("done");
          return;
        }
        setPhase("holding");
        setElapsed(0);
        timeout.current = setTimeout(() => setPhase("ready"), hold);
      }}
      onPressOut={() => {
        clearTimeout(timeout.current);
        if (stop.current) return;
        if (phase === "ready") {
          start.current = performance.now();
          setPhase("running");
        } else setPhase("idle");
      }}
    >
      <Text
        style={{
          fontFamily: "Digital",
          fontSize: 54,
          color:
            phase === "ready"
              ? color.green
              : phase === "holding"
                ? color.red
                : color.ink,
        }}
      >
        {formatTime(elapsed)}
      </Text>
      <Text style={ui.subtitle}>
        {phase === "ready"
          ? "Release to start"
          : phase === "running"
            ? "Tap to stop"
            : phase === "done"
              ? "Done · Hold to try again"
              : "Hold here"}
      </Text>
    </Pressable>
  );
}
export function Tutorial({
  step,
  create,
  go,
  finish,
  skip,
  prefs,
}: {
  step: number;
  create: () => void;
  go: (i: number) => void;
  finish: () => void;
  skip: () => void;
  prefs: Preferences;
}) {
  const [title, , copy] = lessons[step];
  return (
    <Sheet title={title} closeLabel="Skip" onClose={skip}>
      <Text
        style={[ui.text, { fontSize: 16, lineHeight: 25, marginBottom: 20 }]}
      >
        {copy}
      </Text>
      {step === 0 ? (
        <Demo hold={prefs.holdMs ?? 500} />
      ) : step === 3 ? (
        <>
          <View
            style={[ui.row, { justifyContent: "space-evenly", padding: 16 }]}
          >
            {(["222", "333", "pyram", "sq1", "minx"] as const).map((e) => (
              <EventIcon key={e} event={e} size={35} />
            ))}
          </View>
          <Button title="Create a session now" onPress={create} />
        </>
      ) : step === 2 ? (
        <Text
          style={{
            fontFamily: "Digital",
            fontSize: 44,
            textAlign: "center",
            color: color.accent,
          }}
        >
          15 +2 DNF
        </Text>
      ) : (
        <View style={[ui.row, { justifyContent: "center", padding: 12 }]}>
          <Ionicons
            name={
              step === 1
                ? "hand-left-outline"
                : step === 4
                  ? "list-outline"
                  : step === 5
                    ? "layers-outline"
                    : "grid-outline"
            }
            size={29}
            color={color.accent}
          />
          <Text style={[ui.text, { fontSize: 20 }]}>{lessons[step][1]}</Text>
        </View>
      )}
      <View style={[ui.between, { marginTop: 26 }]}>
        <Button title="Back" disabled={!step} onPress={() => go(step - 1)} />
        <Text style={ui.subtitle}>
          {step + 1} of {lessons.length}
        </Text>
        {step === lessons.length - 1 ? (
          <Button title="Set levels" onPress={finish} />
        ) : (
          <Button title="Next" onPress={() => go(step + 1)} />
        )}
      </View>
    </Sheet>
  );
}
