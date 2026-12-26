import { useEffect, useState, memo } from "react";
import { ActivityIndicator, Image, Text, View, Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import icons from "../generated/eventIcons.json";
import { events, EventId, trainer } from "../domain/events";
import { puzzleRequest } from "../domain/scrambles/bridge";
import { CubeNet } from "./CubePreview";
import { color, ui } from "./theme";
import { useResponsiveLayout } from "./responsive";

export function EventIcon({
  event,
  size = 30,
  tint = color.accent,
}: {
  event: EventId;
  size?: number;
  tint?: string;
}) {
  const icon = icons[event as keyof typeof icons];
  if (!icon)
    return (
      <Ionicons
        name={
          event === "zbll"
            ? "cube-outline"
            : event === "oll"
              ? "layers-outline"
              : "swap-horizontal"
        }
        size={size}
        color={tint}
      />
    );
  return (
    <Svg width={size} height={size} viewBox={icon.box}>
      <Path transform="scale(1,-1)" d={icon.path} fill={tint} />
    </Svg>
  );
}
export function EventPicker({
  guided = false,
  event,
  select,
}: {
  event: EventId;
  select: (next: EventId) => void;
  guided?: boolean;
}) {
  const { wide } = useResponsiveLayout();
  const extra: EventId[] = [
    "333oh",
    "333bf",
    "444bf",
    "555bf",
    "333fm",
    "333mbf",
  ];
  const [more, setMore] = useState(extra.includes(event));
  const primary = (Object.keys(events) as EventId[]).filter(
    (e) => !extra.includes(e) && (!guided || !trainer(e)),
  );
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: 18,
      }}
    >
      {(more ? [...primary, ...extra] : primary).map((id) => {
        const chosen = event === id && !(guided && id === "333");
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={events[id]}
            key={id}
            disabled={guided && id === "333"}
            onPress={() => select(id)}
            style={({ pressed }) => [
              ui.chip,
              {
                width: wide && !trainer(id) ? "15.5%" : "31.6%",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                paddingHorizontal: 2,
                paddingVertical: 7,
                backgroundColor: color.bg,
              },
              guided && id === "333" && { opacity: 0.35 },
              chosen && ui.selected,
              pressed && { opacity: 0.65 },
            ]}
          >
            <EventIcon event={id} tint={chosen ? color.accent : color.ink} />
            <Text style={[ui.text, { fontSize: 13, textAlign: "center" }]}>
              {events[id]}
            </Text>
            {chosen && (
              <Ionicons
                name="checkmark-circle"
                color={color.accent}
                size={16}
                style={{ position: "absolute", right: 3, top: 3 }}
              />
            )}
          </Pressable>
        );
      })}
      {!more && (
        <Pressable
          accessibilityRole="button"
          style={[
            ui.row,
            { width: "100%", minHeight: 44, justifyContent: "center" },
          ]}
          onPress={() => setMore(true)}
        >
          <Text style={ui.text}>More events</Text>
          <Ionicons name="chevron-down" size={18} color={color.accent} />
        </Pressable>
      )}
    </View>
  );
}

export const PuzzlePreview = memo(function PuzzlePreview({
  event,
  notation,
  size,
  bright = false,
}: {
  event: EventId;
  notation: string;
  size: number;
  bright?: boolean;
}) {
  const classic = event === "333" || !!trainer(event) || event === "333oh";
  const [image, setImage] = useState<string | null>();
  useEffect(() => {
    if (classic || !notation) return;
    let current = true;
    setImage(undefined);
    puzzleRequest(event, notation, bright).then(
      (uri) => {
        if (current) setImage(uri);
      },
      () => {
        if (current) setImage(null);
      },
    );
    return () => {
      current = false;
    };
  }, [classic, notation, event, bright]);
  if (!notation) return null;
  if (classic)
    return (
      <CubeNet
        notation={notation}
        whiteTop={!trainer(event)}
        bright={bright}
        size={size}
      />
    );
  if (image === null)
    return <Text style={ui.subtitle}>Preview unavailable</Text>;
  return image ? (
    <Image
      source={{ uri: image }}
      accessibilityLabel={events[event] + " scramble diagram"}
      resizeMode="contain"
      style={{ width: size, height: size * 0.75 }}
    />
  ) : (
    <ActivityIndicator color={color.accent} />
  );
});
