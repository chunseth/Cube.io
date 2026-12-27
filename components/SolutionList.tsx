import { useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { Button, SheetForm } from "./common";
import { Ionicons } from "@expo/vector-icons";
import {
  checkSolution,
  deleteCustomSolution,
  moveSolution,
  orderedSolutions,
  resetSolutionOrder,
  selectSolution,
  selectDailySolution,
} from "../domain/solutionOrder";
import { solutionVariant, trainerSetup } from "../domain/lastLayer";
import { Case, Store } from "../domain/models";
import { UpdateStore } from "../domain/achievements";
import { color, ui } from "./theme";

export function SetupMoves({ moves }: { moves: string }) {
  if (!moves) return null;
  return (
    <View style={[ui.card, { marginTop: 16 }]}>
      <Text style={[ui.label, { textAlign: "center" }]}>SETUP FROM SOLVED</Text>
      <Text
        selectable
        style={[
          ui.text,
          { textAlign: "center", color: color.green, lineHeight: 24 },
        ]}
      >
        {trainerSetup(moves)}
      </Text>
      <Text style={[ui.subtitle, { textAlign: "center", marginTop: 8 }]}>
        Start with yellow on top and green in front.
      </Text>
    </View>
  );
}

const rowTransition = LinearTransition.duration(320);

export function SolutionList({
  item,
  store,
  update,
  play,
  daily = false,
}: {
  store: Store;
  update: UpdateStore;
  item: Pick<Case, "id" | "setup" | "algorithms" | "algorithmSources"> & {
    type: "OLL" | "PLL" | "ZBLL";
  };
  daily?: boolean;
  play: (moves: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const order = orderedSolutions(store, item);
  const selected = store.selected[item.id] ?? [];
  function row(a: string, i: number) {
    const source = item.algorithmSources?.find((s) => s.moves === a)?.source;
    const credit =
      item.type === "ZBLL" && item.algorithms.includes(a)
        ? (source ?? "Cubing.io")
        : source === "cubeskills"
          ? "CubeSkills"
          : source === "cubing.io"
            ? "Cubing.io"
            : null;
    const personal =
      !item.algorithms.includes(a) && !!store.custom[item.id]?.includes(a);
    const label = personal
      ? "Your algorithm"
      : [credit, solutionVariant(a)].filter(Boolean).join(" · ");
    const checked = checkSolution(item, a);
    const { before, restore, after, sequence } =
      "sequence" in checked ? checked : {};
    const known = !!sequence && selected.includes(a);
    const card = [ui.card, known && ui.selected];
    const content = (
      <>
        <Text style={[ui.text, { lineHeight: 24 }]}>
          {before && <Text style={{ color: color.accent }}>{before} </Text>}
          {a}
          {(restore || after) && (
            <Text style={{ color: color.accent }}>
              {" "}
              {[restore, after].filter(Boolean).join(" ")}
            </Text>
          )}
        </Text>
        <Text style={[ui.subtitle, { fontSize: 11, marginTop: 6 }]}>
          {known ? "✓ " : ""}
          {label}
          {item.type === "ZBLL" ? " · " + a.split(" ").length + " turns" : ""}
        </Text>
        {checked.error && <Text style={ui.error}>{checked.error}</Text>}
      </>
    );
    if (!editing)
      return (
        <Animated.View
          key={a}
          layout={rowTransition}
          style={[...card, { padding: 0, zIndex: i === 0 ? 1 : 0 }]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: known }}
              accessibilityLabel={`${sequence ?? a}. ${label}.`}
              accessibilityHint={
                personal ? "Hold to delete this algorithm." : "Hold to preview."
              }
              delayLongPress={450}
              onLongPress={() => {
                if (personal) setDeleting(a);
                else if (sequence) play(sequence);
              }}
              onPress={() => {
                if (!sequence || deleting === a) return;
                setDeleting(null);
                if (daily)
                  update((s) => selectDailySolution(s, item, a), {
                    learning: "learn",
                  });
                else update((s) => selectSolution(s, item, a));
              }}
              style={{ flex: 1, padding: 16, paddingRight: 6 }}
            >
              {content}
            </Pressable>
            {sequence && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Preview algorithm ${i + 1}`}
                onPress={() => {
                  setDeleting(null);
                  play(sequence);
                }}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  marginRight: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Ionicons
                  name="play-circle-outline"
                  size={27}
                  color={color.accent}
                />
              </Pressable>
            )}
          </View>
          {personal && deleting === a && (
            <View
              style={[ui.between, { paddingHorizontal: 16, paddingBottom: 10 }]}
            >
              <Text style={ui.text}>Delete this algorithm?</Text>
              <View style={ui.row}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDeleting(null)}
                  style={ui.chip}
                >
                  <Text style={ui.text}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setDeleting(null);
                    update((s) => deleteCustomSolution(s, item, a));
                  }}
                  style={[ui.chip, { borderColor: color.red }]}
                >
                  <Text style={[ui.buttonText, { color: color.red }]}>
                    Delete
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </Animated.View>
      );
    return (
      <Animated.View
        key={a}
        layout={rowTransition}
        style={[
          ...card,
          { flexDirection: "row", alignItems: "center", padding: 12, gap: 8 },
        ]}
      >
        <View style={{ flex: 1 }}>{content}</View>
        <View style={{ flexDirection: "row" }}>
          {([-1, 1] as const).map((step) => {
            const direction = step < 0 ? "up" : "down";
            const disabled = i + step < 0 || i + step >= order.length;
            return (
              <Pressable
                key={direction}
                accessibilityRole="button"
                accessibilityLabel={`Move algorithm ${i + 1} ${direction}`}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => update((s) => moveSolution(s, item, a, step))}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: disabled ? 0.25 : pressed ? 0.6 : 1,
                })}
              >
                <Ionicons
                  name={step < 0 ? "arrow-up" : "arrow-down"}
                  size={21}
                  color={color.accent}
                />
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
    );
  }
  return (
    <>
      <View style={[ui.between, { marginTop: 18, marginBottom: 8 }]}>
        <Text style={[ui.label, { marginBottom: 0 }]}>
          ALGORITHMS · {order.length}
        </Text>
        {order.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              editing ? "Done reordering algorithms" : "Reorder algorithms"
            }
            onPress={() => {
              setDeleting(null);
              setEditing(!editing);
            }}
            style={[
              ui.chip,
              ui.row,
              { gap: 6, flexWrap: "nowrap" },
              editing && ui.selected,
            ]}
          >
            <Ionicons
              name={editing ? "checkmark" : "swap-vertical"}
              color={color.accent}
              size={16}
            />
            <Text style={[ui.buttonText, { color: color.accent }]}>
              {editing ? "Done" : "Reorder"}
            </Text>
          </Pressable>
        )}
      </View>
      {editing ? (
        <View style={[ui.between, { marginBottom: 8 }]}>
          <Text style={ui.subtitle}>Order saves automatically.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => update((s) => resetSolutionOrder(s, item.id))}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={[ui.buttonText, { color: color.accent }]}>
              Reset order
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text style={[ui.subtitle, { marginBottom: 12 }]}>
          {daily
            ? "Tap to select and mark the case as learned."
            : "Tap to select and move to the top."}{" "}
          {store.custom[item.id]?.length
            ? "Hold your own algorithm to delete it. "
            : ""}
          Blue moves align the diagram or finish the solve.
          {item.type === "ZBLL" && " Turn counts exclude blue moves."}
        </Text>
      )}
      {order.map(row)}
      {!daily && (
        <CustomSolutionInput
          key={item.id}
          hidden={editing}
          onAdd={(input) => {
            const checked = checkSolution(item, input);
            if (!("sequence" in checked)) return checked.error;
            Keyboard.dismiss();
            update((s) => selectSolution(s, item, checked.moves, true));
            setDeleting(null);
            play(checked.sequence);
          }}
        />
      )}
    </>
  );
}

function CustomSolutionInput({
  hidden,
  onAdd,
}: {
  hidden: boolean;
  onAdd: (moves: string) => string | undefined;
}) {
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  function submit() {
    const message = onAdd(custom);
    setError(message ?? "");
    if (!message) setCustom("");
  }
  if (hidden) return null;
  return (
    <SheetForm>
      {(input) => (
        <>
          <TextInput
            {...input}
            accessibilityLabel="Add your own algorithm"
            placeholderTextColor={color.muted}
            keyboardAppearance="dark"
            autoCapitalize="characters"
            autoCorrect={false}
            spellCheck={false}
            smartInsertDelete={false}
            style={ui.input}
            placeholder="Add your own algorithm"
            value={custom}
            onChangeText={(text) => {
              setCustom(text);
              setError("");
            }}
            onSubmitEditing={Keyboard.dismiss}
          />
          <Text style={[ui.subtitle, { marginBottom: 10 }]}>
            Press Return to hide the keyboard. Tap Add algorithm to save.
          </Text>
          {!!error && (
            <Text
              accessibilityRole="alert"
              style={[ui.error, { marginBottom: 10 }]}
            >
              {error}
            </Text>
          )}
          <Button
            title="Add algorithm"
            disabled={!custom.trim()}
            onPress={submit}
          />
        </>
      )}
    </SheetForm>
  );
}
