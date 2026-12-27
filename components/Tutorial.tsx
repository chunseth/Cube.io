import { Platform, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { events, eventOf } from "../domain/events";
import { formatTime } from "../domain/statistics";
import { Practice, practiceType } from "../domain/tutorial";
import type { TimerPhase } from "../domain/timer/engine";
import { color, ui } from "./theme";

function hint({ step, store }: Practice, phase: TimerPhase) {
  const session = store.sessions[0];
  const type = practiceType(store);
  switch (step) {
    case "time":
    case "inspect":
      if (phase === "holding")
        return step === "inspect"
          ? "Tap to inspect, then hold until the clock turns green."
          : "Keep holding until the clock turns green.";
      if (phase === "ready") return "Lift your finger to start the timer.";
      if (phase === "running")
        return "Tap the clock to stop. This time is just for practice.";
      if (phase === "inspection")
        return "Hold until green, then release before 15 seconds to avoid a penalty.";
      return step === "time"
        ? "Hold the clock until it turns green, then release. This solve won’t be saved."
        : "Try 15-second inspection. Tap the clock to start the countdown.";
    case "session":
      return `Your time was ${formatTime(session.solves[0].timeMs)}. Tap Session to see your practice solve.`;
    case "review":
      return "Tap your time to see the scramble and penalty options.";
    case "timer":
      return "Tap Timer to practice entering a Stackmat time.";
    case "stackmat":
      return Platform.OS === "web"
        ? "Swipe down on the clock or press ↓ to enter a Stackmat time."
        : "Swipe down on the clock to enter a time from a Stackmat timer.";
    case "penalty":
      return Platform.OS === "web"
        ? "Swipe up on the clock or press ↑ to change the last solve’s penalty."
        : "Swipe up on the clock to change the penalty for the time you just entered.";
    case "create":
      return "Tap + at the top to make a temporary session for another event.";
    case "swipe":
      return Platform.OS === "web"
        ? "Swipe right across the clock or press → for a new scramble."
        : `Swipe right across the clock for a new ${events[eventOf(session)]} scramble.`;
    case "algorithms":
      return "Tap Algorithms to choose a case for last-layer training.";
    case "learn":
      return "Tap the circle on a case to mark it learned for this tutorial.";
    case "train":
      return `Tap Train to practice the ${type} case you chose.`;
    case "trainer":
      return `Open ${type} Trainer to use your learned case.`;
    case "open":
      return "Tap Open timer to get a scramble for that case.";
    case "done":
      return "Tap Finish to return to your timer. Nothing from practice will be saved.";
  }
}

export function Guide({
  practice,
  phase,
  exit,
}: {
  practice: Practice;
  phase: TimerPhase;
  exit: () => void;
}) {
  const done = practice.step === "done";
  const accent = done || phase === "ready" ? color.green : color.accent;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: "#14293e",
        borderTopColor: "#2a506e",
        borderTopWidth: 1,
        paddingLeft: 16,
        paddingRight: 10,
        paddingVertical: 9,
      }}
    >
      <View style={{ flex: 1, gap: 4 }} accessibilityLiveRegion="polite">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Ionicons
            name={done ? "checkmark-circle" : "school-outline"}
            size={15}
            color={accent}
          />
          <Text style={[ui.label, { color: accent, marginBottom: 0 }]}>
            {done ? "TUTORIAL COMPLETE" : "PRACTICE ONLY"}
          </Text>
        </View>
        <Text style={[ui.text, { lineHeight: 19 }]}>
          {hint(practice, phase)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={done ? "Finish tutorial" : "Skip tutorial"}
        onPress={exit}
        style={{
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: 10,
          borderRadius: 12,
          backgroundColor: done ? color.green : undefined,
        }}
      >
        <Text
          style={[ui.buttonText, { color: done ? color.bg : color.accent }]}
        >
          {done ? "Finish" : "Skip"}
        </Text>
      </Pressable>
    </View>
  );
}
