import { useState } from "react";
import { Image, Platform, Pressable, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Preferences, Store } from "../domain/models";
import { ui, color } from "./theme";
import { Button, Sheet } from "./common";
import { KoFiLink } from "./KoFiLink";
import {
  backgroundUri,
  chooseBackground,
  removeBackground,
} from "./background";

export function TimerSettings({
  prefs,
  update,
  close,
  tutorial,
  levels,
}: {
  prefs: Preferences;
  update: (fn: (s: Store) => Store) => void;
  close: () => void;
  tutorial: () => void;
  levels: () => void;
}) {
  const [credits, setCredits] = useState(false);
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const change = (patch: Partial<Preferences>) =>
    update((s) => ({ ...s, preferences: { ...s.preferences, ...patch } }));
  const heading = (label: string) => (
    <Text style={[ui.title, { fontSize: 20, marginTop: 24, marginBottom: 8 }]}>
      {label}
    </Text>
  );
  const toggle = (
    key: keyof Preferences,
    label: string,
    defaultValue = false,
  ) => (
    <View
      style={{
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        minHeight: 52,
        borderBottomWidth: 1,
        borderBottomColor: color.line,
      }}
    >
      <Text style={[ui.text, { fontSize: 16, flex: 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        style={{ alignSelf: "center" }}
        value={Boolean(prefs[key] ?? defaultValue)}
        onValueChange={(v) => change({ [key]: v })}
        trackColor={{ false: color.line, true: color.accent }}
      />
    </View>
  );
  function options<T extends string | number>(
    label: string,
    value: T,
    choices: [T, string][],
    select: (v: T) => void,
  ) {
    return (
      <View style={{ marginVertical: 10, gap: 9 }}>
        <Text style={[ui.text, { fontSize: 16 }]}>{label}</Text>
        <View style={[ui.row, { gap: 5 }]}>
          {choices.map(([v, title]) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: value === v }}
              key={v}
              onPress={() => select(v)}
              style={[
                ui.chip,
                {
                  flexGrow: 1,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: color.bg,
                },
                value === v && ui.selected,
              ]}
            >
              <Text style={ui.buttonText}>{title}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }
  async function photo(clear = false) {
    setError("");
    setPicking(true);
    try {
      const name = clear ? undefined : await chooseBackground();
      if (!clear && !name) return;
      change({ background: name });
      if (prefs.background) await removeBackground(prefs.background);
    } catch {
      setError("Couldn’t update the background. Try another photo.");
    } finally {
      setPicking(false);
    }
  }
  return (
    <Sheet title="Timer settings" closeLabel="Done" onClose={close}>
      <View style={ui.row}>
        <Button title="Timer tutorial" onPress={tutorial} />
        <Button title="OLL & PLL levels" onPress={levels} />
      </View>
      {heading("Timing")}
      {toggle("inspection", "15-second inspection")}
      {prefs.inspection && (
        <>
          <Text style={[ui.subtitle, { marginVertical: 8 }]}>
            Tap to inspect. Hold until green, then release before 15 seconds. At
            15 seconds you get +2, and at 17 seconds you get a DNF.
          </Text>
          {toggle("inspectionUp", "Count up during inspection")}
          {toggle("sound", "Speak 8 and 12 second warnings")}
        </>
      )}
      {options(
        "Hold to start",
        prefs.holdMs ?? 500,
        [
          [200, "0.2 s"],
          [300, "0.3 s"],
          [500, "0.5 s"],
          [750, "0.75 s"],
        ],
        (holdMs) => change({ holdMs }),
      )}
      {options(
        "Solve phases",
        prefs.phaseCount ?? 1,
        [
          [1, "1"],
          [2, "2"],
          [3, "3"],
          [4, "4"],
        ],
        (phaseCount) => change({ phaseCount }),
      )}
      {(prefs.phaseCount ?? 1) > 1 && (
        <Text style={ui.subtitle}>
          Tap at the end of each phase. The final tap stops the timer. See your
          splits in Session.
        </Text>
      )}
      {toggle("haptics", "Haptic feedback")}
      {toggle("confirmTime", "Review each result")}
      {toggle("keepAwake", "Keep screen awake", true)}
      {Platform.OS !== "web" && toggle("portrait", "Lock portrait orientation")}
      {heading("Clock")}
      {options<NonNullable<Preferences["runningDisplay"]>>(
        "While solving",
        prefs.runningDisplay ?? "full",
        [
          ["full", "12.34"],
          ["tenths", "12.3"],
          ["seconds", "12"],
          ["hidden", "Hidden"],
        ],
        (runningDisplay) => change({ runningDisplay }),
      )}
      <Text style={ui.subtitle}>Saved times keep their full precision.</Text>
      {options(
        "Timer size",
        prefs.timerSize ?? 1,
        [
          [0.8, "Small"],
          [1, "Standard"],
          [1.25, "Large"],
        ],
        (timerSize) => change({ timerSize }),
      )}
      {toggle("smallDecimals", "Smaller decimal digits")}
      <Text style={[ui.text, { fontSize: 16, marginTop: 14 }]}>
        Timer color
      </Text>
      <View style={[ui.row, { gap: 2, marginVertical: 8 }]}>
        {[
          [color.timerIdle, "Ice"],
          [color.accent, "Blue"],
          ["#78f2ba", "Mint"],
          ["#ffd95a", "Gold"],
          ["#ffa17f", "Coral"],
          ["#d4baff", "Lilac"],
        ].map(([tint, label]) => {
          const checked = (prefs.timerColor ?? color.timerIdle) === tint;
          return (
            <Pressable
              key={tint}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked }}
              onPress={() => change({ timerColor: tint })}
              style={{ padding: 5 }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  backgroundColor: tint,
                  borderRadius: 17,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                {checked && (
                  <Ionicons name="checkmark" color={color.bg} size={22} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      {heading("Scramble & layout")}
      {options(
        "Scramble text",
        prefs.scrambleSize ?? 1,
        [
          [0.85, "Small"],
          [1, "Standard"],
          [1.25, "Large"],
        ],
        (scrambleSize) => change({ scrambleSize }),
      )}
      {toggle("bright", "Bright puzzle colors")}
      {toggle("hidePreview", "Hide puzzle preview")}
      {toggle("hideStats", "Hide statistics")}
      {heading("Background")}
      {prefs.background && (
        <Image
          source={{ uri: backgroundUri(prefs.background) }}
          style={{ height: 120, borderRadius: 12, marginBottom: 10 }}
        />
      )}
      <View style={ui.row}>
        <Button
          disabled={picking}
          title={prefs.background ? "Change photo" : "Choose photo"}
          onPress={() => void photo()}
        />
        {prefs.background && (
          <Button
            disabled={picking}
            title="Remove"
            onPress={() => void photo(true)}
          />
        )}
      </View>
      {!!error && <Text style={ui.error}>{error}</Text>}
      {prefs.background &&
        options(
          "Photo opacity",
          prefs.backgroundOpacity ?? 0.35,
          [
            [0.2, "20%"],
            [0.35, "35%"],
            [0.5, "50%"],
            [0.65, "65%"],
          ],
          (backgroundOpacity) => change({ backgroundOpacity }),
        )}
      <Text style={[ui.subtitle, { marginVertical: 14 }]}>
        Your photo stays on this device.
      </Text>
      {heading("Support Cubing.io")}
      <KoFiLink />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: credits }}
        onPress={() => setCredits((v) => !v)}
        style={{ paddingVertical: 14 }}
      >
        <Text style={[ui.text, { color: color.accent }]}>
          Puzzle software & licenses
        </Text>
      </Pressable>
      {credits && (
        <Text selectable style={ui.subtitle}>
          {require("../generated/puzzleCredits.json").text}
        </Text>
      )}
    </Sheet>
  );
}
