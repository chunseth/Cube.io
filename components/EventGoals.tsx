import { useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import { EventId, events } from "../domain/events";
import {
  eventScore,
  goalsFor,
  benchmarkNote,
  scoredEvent,
  windowLabel,
} from "../domain/eventMilestones";
import { Penalty, Solve, Store } from "../domain/models";
import { Button } from "./common";
import { color, ui } from "./theme";

export function EventGoals({
  event,
  earned,
}: {
  event: EventId;
  earned: Store["achievements"];
}) {
  const [window, setWindow] = useState(1);
  const options =
    event === "333mbf" ? [1] : scoredEvent(event) ? [1, 3] : [1, 3, 5, 12, 100];
  const goals = goalsFor(event, window);
  if (!goals.length) return null;
  const next = goals.find((goal) => earned[goal.key] === undefined);
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={ui.label}>{events[event]} · MILESTONES</Text>
      <Text style={[ui.text, { marginBottom: 12 }]}>
        {next
          ? "Next across all sessions · " + next.text
          : "All targets reached"}
      </Text>
      {options.length > 1 && (
        <View style={[ui.row, { gap: 6, marginBottom: 12 }]}>
          {options.map((n) => (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ checked: n === window }}
              onPress={() => setWindow(n)}
              style={[
                ui.chip,
                {
                  flex: 1,
                  paddingHorizontal: 2,
                  alignItems: "center",
                  justifyContent: "center",
                },
                window === n && ui.selected,
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[ui.text, { fontSize: 13 }]}
              >
                {n === 1 ? "Single" : windowLabel(n)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <Text style={[ui.subtitle, { marginBottom: 8 }]}>
        {benchmarkNote(event, window)}
      </Text>
      {goals.map((goal) => {
        const achieved = earned[goal.key] !== undefined;
        const tint = achieved
          ? color.green
          : goal === next
            ? color.accent
            : color.muted;
        return (
          <View
            key={goal.key}
            style={[
              ui.between,
              {
                paddingVertical: 9,
                borderBottomWidth: 1,
                borderColor: color.line,
              },
            ]}
          >
            <Text
              style={[
                ui.text,
                { flex: 1, color: goal.world ? "#f4d45b" : color.ink },
              ]}
            >
              {goal.text}
            </Text>
            <Text style={[ui.text, { fontSize: 12, color: tint }]}>
              {achieved ? "Earned" : goal === next ? "Next" : ""}
              {goal.world
                ? (achieved || goal === next ? " · " : "") + "World-class"
                : ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function ScoreEntry({
  event,
  solve,
  onSave,
}: {
  event: EventId;
  solve: Solve;
  onSave: (value: Solve["score"], penalty: Penalty) => void;
}) {
  const prev = solve.score;
  const [moves, setMoves] = useState(
    prev?.event === "333fm" ? String(prev.moves) : "",
  );
  const [solved, setSolved] = useState(
    prev?.event === "333mbf" ? String(prev.solved) : "",
  );
  const locked =
    solve.details?.event === "333mbf"
      ? solve.details.scrambles.length
      : undefined;
  const [attempted, setAttempted] = useState(
    locked
      ? String(locked)
      : prev?.event === "333mbf"
        ? String(prev.attempted)
        : "",
  );
  if (!scoredEvent(event)) return null;
  if (solve.details?.event === "333fm")
    return (
      <View style={{ marginVertical: 18, gap: 10 }}>
        <Text style={ui.label}>WRITTEN SOLUTION</Text>
        <Text style={[ui.title, { fontSize: 22 }]}>
          {prev?.event === "333fm" ? prev.moves + " moves" : "DNF"}
        </Text>
        {!!solve.details.reason && (
          <Text style={ui.error}>{solve.details.reason}</Text>
        )}
        {!!solve.details.solution && (
          <Text selectable style={[ui.text, { lineHeight: 23 }]}>
            {solve.details.solution}
          </Text>
        )}
      </View>
    );
  const multi = event === "333mbf";
  const score: Solve["score"] = multi
    ? { event: "333mbf", solved: Number(solved), attempted: Number(attempted) }
    : { event: "333fm", moves: Number(moves) };
  const dnf =
    score.event === "333mbf" &&
    solved !== "" &&
    score.attempted >= 2 &&
    score.solved <= score.attempted &&
    (score.solved < 2 || 2 * score.solved < score.attempted);
  const penalty = dnf
    ? "DNF"
    : solve.penalty === "DNF" && multi
      ? "none"
      : solve.penalty;
  const value = eventScore(event, { ...solve, score, penalty });
  const valid = value !== null || dnf;
  const field = (label: string, text: string, set: (value: string) => void) => (
    <View style={{ flex: 1 }}>
      <Text style={ui.text}>{label}</Text>
      <TextInput
        keyboardType="number-pad"
        keyboardAppearance="dark"
        accessibilityLabel={label}
        style={[ui.input, { marginVertical: 6 }]}
        editable={!(locked && label === "Attempted")}
        maxLength={multi ? undefined : 2}
        placeholder="–"
        placeholderTextColor={color.muted}
        value={text}
        onChangeText={(v) => {
          if (/^\d*$/.test(v)) set(v);
        }}
      />
    </View>
  );
  const save = (value: Solve["score"]) => {
    Keyboard.dismiss();
    onSave(value, value ? penalty : solve.penalty);
  };
  return (
    <View style={{ marginVertical: 14, gap: 8 }}>
      <Text style={ui.label}>
        {multi ? "MULTI-BLIND" : "FEWEST MOVES"} SCORE
      </Text>
      <View style={ui.row}>
        {multi ? (
          <>
            {field("Solved", solved, setSolved)}
            {field("Attempted", attempted, setAttempted)}
          </>
        ) : (
          field("Solution moves", moves, setMoves)
        )}
      </View>
      <Text style={ui.subtitle}>
        {dnf
          ? "DNF · Fewer than two solved or more missed than solved."
          : penalty === "DNF"
            ? "DNFs don’t earn milestones."
            : solve.timeMs >= 3601000 || (!multi && solve.timeMs > 3600000)
              ? "Only attempts within one hour qualify."
              : multi
                ? valid
                  ? `${value} points · Solved minus missed`
                  : "Solve at least two and at least half. Allow 10 minutes per cube, up to 60 minutes."
                : "Enter 1–80 moves for a solution found within one hour."}
      </Text>
      <View style={ui.row}>
        <Button
          title="Save score"
          disabled={!valid}
          onPress={() => save(score)}
        />
        {prev && (
          <Button
            title="Clear score"
            onPress={() => {
              setMoves("");
              setSolved("");
              if (!locked) setAttempted("");
              save(undefined);
            }}
          />
        )}
      </View>
    </View>
  );
}
