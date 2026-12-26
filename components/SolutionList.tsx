import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  moveSolution,
  orderedSolutions,
  resetSolutionOrder,
  selectSolution,
  selectDailySolution,
} from "../domain/solutionOrder";
import { solutionAlignment, solutionVariant } from "../domain/lastLayer";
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
        {moves}
      </Text>
      <Text style={[ui.subtitle, { textAlign: "center", marginTop: 8 }]}>
        Start with yellow on top and green in front.
      </Text>
    </View>
  );
}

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
    const label = credit
      ? `${credit} · ${solutionVariant(a)}`
      : "Your algorithm";
    const alignment = item.setup
      ? solutionAlignment(item.setup, a, item.type)
      : null;
    const { before = "", restore = "", after = "" } = alignment ?? {};
    const sequence = [before, a, restore, after].filter(Boolean).join(" ");
    const known = selected.includes(a);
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
          {known ? " ✓" : ""}
        </Text>
        <Text style={[ui.subtitle, { fontSize: 11, marginTop: 6 }]}>
          {label}
          {item.type === "ZBLL" ? " · " + a.split(" ").length + " turns" : ""}
        </Text>
      </>
    );
    if (!editing)
      return (
        <Pressable
          key={a}
          accessibilityRole="button"
          accessibilityState={{ selected: known }}
          accessibilityLabel={`${sequence}. ${label}. Tap to select, hold to animate.`}
          delayLongPress={350}
          onLongPress={() => play(sequence)}
          onPress={() =>
            daily
              ? update((s) => selectDailySolution(s, item, a), {
                  learning: "learn",
                })
              : update((s) => selectSolution(s, item, a))
          }
          style={card}
        >
          {content}
        </Pressable>
      );
    return (
      <View
        key={a}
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
      </View>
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
            onPress={() => setEditing(!editing)}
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
          Hold to animate. Blue moves align the diagram or finish the solve.
          {item.type === "ZBLL" && " Turn counts exclude blue moves."}
        </Text>
      )}
      {order.map(row)}
    </>
  );
}
