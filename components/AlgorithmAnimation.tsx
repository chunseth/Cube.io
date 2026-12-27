import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Polygon } from "react-native-svg";
import {
  animationRig,
  projectStickers,
  advancePlayback,
  initialPlayback,
  playbackFrame,
  seekToMove,
  togglePlayback,
  Turn,
} from "../domain/algorithmAnimation";
import { color, ui } from "./theme";
const palette: Record<string, string> = {
  U: "#ffda67",
  R: "#f3a45c",
  F: "#5bd3aa",
  D: "#f4f5ef",
  L: "#f27c8b",
  B: "#74b5ff",
};
export function AlgorithmPreview({
  title,
  algorithm,
  type,
  onClose,
}: {
  title: string;
  algorithm: string;
  type: "OLL" | "PLL" | "ZBLL";
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const sideBySide = width >= 530 && height < 510;
  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#00000088",
        padding: 16,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close algorithm preview"
        onPress={onClose}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
        }}
      />
      <View
        onStartShouldSetResponder={() => true}
        style={{
          width: "100%",
          maxWidth: sideBySide ? 680 : 420,
          borderRadius: 24,
          maxHeight: "100%",
          padding: 16,
          backgroundColor: color.surface,
          borderWidth: 1,
          borderColor: color.line,
          elevation: 12,
          boxShadow: "0 12px 40px #00000066",
        }}
      >
        <View style={ui.between}>
          <Text style={[ui.label, { marginBottom: 0, flex: 1 }]}>
            {title} · Algorithm preview
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close preview"
            onPress={onClose}
            hitSlop={8}
            style={{ padding: 6 }}
          >
            <Ionicons name="close" size={22} color={color.muted} />
          </Pressable>
        </View>
        <AlgorithmAnimation
          key={algorithm}
          algorithm={algorithm}
          type={type}
          sideBySide={sideBySide}
          cubeSize={Math.min(
            240,
            Math.max(90, height - (sideBySide ? 120 : 370)),
          )}
        />
      </View>
    </View>
  );
}

function AlgorithmAnimation({
  algorithm,
  type,
  sideBySide,
  cubeSize,
}: {
  sideBySide: boolean;
  cubeSize: number;
  algorithm: string;
  type: "OLL" | "PLL" | "ZBLL";
}) {
  const rig = useMemo(() => {
    try {
      return animationRig(algorithm, type);
    } catch {
      return null;
    }
  }, [algorithm, type]);
  const [state, setState] = useState(initialPlayback);
  const length = rig ? rig.turns.length + rig.returnTurns.length : 0;
  const running = state.mode !== "paused";
  const seek = useCallback(
    (move: number) => {
      setState((current) => seekToMove(current, move, length));
    },
    [length],
  );

  useEffect(() => {
    if (!running || !length) return;
    let request: number;
    let previous = performance.now();
    const tick = () => {
      const now = performance.now();
      const delta = now - previous;
      previous = now;
      setState((current) => advancePlayback(current, delta, length));
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [running, length]);

  if (!rig)
    return (
      <Text style={ui.error}>
        This algorithm contains unsupported move notation.
      </Text>
    );
  const { stickers, move, complete } = playbackFrame(rig, state);
  const action = running ? "Pause" : complete ? "Replay" : "Play";
  return (
    <View
      style={{
        flexShrink: 1,
        flexDirection: sideBySide ? "row" : "column",
        alignItems: "center",
      }}
    >
      <Svg
        accessibilityLabel={`${type} hollow cube animation: ${algorithm}`}
        width={sideBySide ? "40%" : "100%"}
        height={cubeSize}
        viewBox="-140 -134 280 268"
      >
        {projectStickers(stickers).map((s) => (
          <Polygon
            key={s.id}
            points={s.points}
            fill={
              s.backFacing ? "#222c39" : s.muted ? "#344050" : palette[s.color]
            }
            stroke={s.backFacing || s.muted ? "none" : "#111c29"}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        ))}
      </Svg>
      <View
        style={{
          width: sideBySide ? "60%" : "100%",
          flexShrink: 1,
          alignItems: "center",
          maxHeight: sideBySide ? cubeSize : undefined,
        }}
      >
        <View style={[ui.row, { marginVertical: 10, flexWrap: "nowrap" }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to starting position"
            onPress={() => seek(0)}
            style={[ui.chip, { justifyContent: "center" }]}
          >
            <Ionicons name="play-skip-back" size={16} color={color.accent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action}
            onPress={() =>
              setState((current) => togglePlayback(current, length))
            }
            style={[
              ui.button,
              ui.row,
              { minWidth: 98, paddingVertical: 10, gap: 6 },
            ]}
          >
            <Ionicons
              name={running ? "pause" : complete ? "refresh" : "play"}
              size={16}
              color={color.accent}
            />
            <Text style={ui.buttonText}>{action}</Text>
          </Pressable>
          <Text style={[ui.subtitle, { fontVariant: ["tabular-nums"] }]}>
            {move} / {rig.turns.length}
            {state.mode === "seeking" ? " · 3×" : ""}
          </Text>
        </View>
        <Text style={[ui.badge, { marginBottom: 10 }]}>
          Tap a move to pause after it
        </Text>
        <MoveButtons turns={rig.turns} move={move} seek={seek} />
      </View>
    </View>
  );
}

const MoveButtons = memo(function MoveButtons({
  turns,
  move,
  seek,
}: {
  turns: Turn[];
  move: number;
  seek: (move: number) => void;
}) {
  return (
    <ScrollView
      style={{ width: "100%", flexGrow: 0 }}
      contentContainerStyle={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: 4,
      }}
    >
      {turns.map(({ token }, i) => {
        const active = i + 1 === move;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={`Move ${i + 1}, ${token}`}
            accessibilityState={{ selected: active }}
            onPress={() => seek(i + 1)}
            style={({ pressed }) => ({
              minWidth: 40,
              minHeight: 42,
              justifyContent: "center",
              alignItems: "center",
              borderRadius: 10,
              backgroundColor: active
                ? palette.U
                : pressed
                  ? color.blue
                  : color.bg,
            })}
          >
            <Text
              style={[
                ui.text,
                {
                  fontWeight: "600",
                  color: active
                    ? color.surface
                    : i < move
                      ? color.muted
                      : color.ink,
                },
              ]}
            >
              {token}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});
