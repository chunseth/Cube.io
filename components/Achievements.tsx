import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AchievementBanner as Banner,
  RecordScroll,
  recordLabel,
} from "../domain/achievements";
import { formatAverage, formatTime } from "../domain/statistics";
import { color } from "./theme";
import { events, trainer } from "../domain/events";
import { scoredEvent } from "../domain/eventMilestones";
import { EventIcon } from "./Puzzle";
import { Ionicons } from "@expo/vector-icons";

// Fit timer notifications over the header, with a gap above and below.
const timerBannerInset = 6;
const timerBannerHeight = 64;
export const timerBannerSpace = timerBannerHeight + 2 * timerBannerInset;

const BannerContext = createContext<{
  banner?: Banner;
  paused: boolean;
  dismiss: (id: string) => void;
}>({ paused: false, dismiss: () => {} });

export function AchievementProvider({
  children,
  ...value
}: {
  children: ReactNode;
  banner?: Banner;
  paused: boolean;
  dismiss: (id: string) => void;
}) {
  return (
    <BannerContext.Provider value={value}>{children}</BannerContext.Provider>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReduced(value);
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

// Sheets host their own banner. The timer is already inside the safe area.
export function AchievementBanner({
  timerWidth,
}: {
  timerWidth?: "60%" | "100%";
}) {
  const overTimer = !!timerWidth;
  const { banner, paused, dismiss } = useContext(BannerContext);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const y = useRef(new Animated.Value(-8)).current;
  useEffect(() => {
    if (!banner || paused) return;
    y.setValue(reduced ? 0 : -8);
    const animation = Animated.timing(y, {
      toValue: 0,
      duration: reduced ? 0 : 240,
      useNativeDriver: true,
    });
    animation.start();
    const timeout = setTimeout(() => dismiss(banner.id), 4500);
    return () => {
      animation.stop();
      clearTimeout(timeout);
    };
  }, [banner?.id, paused, dismiss, reduced, y]);
  if (!banner || paused) return null;
  const event = banner.event;
  const accent = banner.world
    ? "#f4d45b"
    : event && trainer(event)
      ? "#bca7ff"
      : color.accent;
  const heading = event
    ? events[event] +
      (banner.world
        ? scoredEvent(event)
          ? " · World-class score"
          : " · World-class pace"
        : "")
    : "";
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: overTimer ? timerBannerInset : insets.top + 12,
        left: overTimer ? 0 : insets.left,
        right: overTimer ? undefined : insets.right,
        width: timerWidth,
        paddingHorizontal: 16,
        zIndex: 100,
        alignItems: "center",
      }}
    >
      <Animated.View
        style={{ transform: [{ translateY: y }], width: "100%", maxWidth: 480 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${heading ? heading + ". " : ""}${banner.text}. Dismiss notification`}
          accessibilityLiveRegion="polite"
          onPress={() => dismiss(banner.id)}
          style={{
            backgroundColor: color.surface,
            borderColor: accent,
            borderWidth: 1,
            borderRadius: 16,
            paddingHorizontal: 16,
            height: overTimer ? timerBannerHeight : undefined,
            paddingVertical: overTimer ? 0 : event ? 11 : 17,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            shadowColor: "#000",
            shadowOpacity: 0.2,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 4 },
            elevation: 10,
          }}
        >
          {event && <EventIcon event={event} size={30} tint={accent} />}
          <View style={{ flex: 1, gap: 3 }}>
            {event && (
              <Text
                numberOfLines={overTimer ? 1 : undefined}
                adjustsFontSizeToFit={overTimer}
                style={{
                  fontFamily: "Inter",
                  fontSize: 13,
                  fontWeight: "600",
                  color: accent,
                }}
              >
                {heading}
              </Text>
            )}
            <Text
              numberOfLines={overTimer ? 1 : undefined}
              adjustsFontSizeToFit={overTimer}
              style={{
                color: color.ink,
                fontFamily: "Inter",
                fontSize: event ? 16 : 14,
                textAlign: event ? "left" : "center",
              }}
            >
              {banner.text}
            </Text>
          </View>
          {banner.world && <Ionicons name="trophy" size={24} color={accent} />}
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function RecordTicker({
  record,
  onComplete,
}: {
  record: RecordScroll;
  onComplete: (id: string) => void;
}) {
  const reduced = useReducedMotion();
  const x = useRef(new Animated.Value(10000)).current;
  const [width, setWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const text = record.records
    .map(
      ({ window, timeMs }) =>
        `New ${recordLabel(window)} best · ${window === 1 ? formatTime(timeMs) : formatAverage(timeMs)}`,
    )
    .join("     •     ");
  useEffect(() => {
    if (reduced) {
      const timeout = setTimeout(() => onComplete(record.id), 6000);
      return () => clearTimeout(timeout);
    }
    if (!width || !textWidth) return;
    x.setValue(width);
    const animation = Animated.timing(x, {
      toValue: -textWidth,
      duration: Math.max(1500, ((width + textWidth) / 300) * 1000),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) onComplete(record.id);
    });
    return () => animation.stop();
  }, [record.id, text, width, textWidth, reduced, onComplete, x]);
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityLabel={text}
      pointerEvents="none"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: 44, overflow: "hidden", justifyContent: "center" }}
    >
      {reduced ? (
        <Text
          numberOfLines={1}
          style={{
            fontFamily: "Inter",
            fontSize: 32,
            lineHeight: 40,
            color: "#ffffff",
            textAlign: "center",
          }}
        >
          {text}
        </Text>
      ) : (
        <View style={{ flex: 1, overflow: "hidden" }}>
          <Animated.View
            onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}
            style={{
              alignSelf: "flex-start",
              flexShrink: 0,
              transform: [{ translateX: x }],
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                fontFamily: "Inter",
                fontSize: 32,
                lineHeight: 40,
                color: "#ffffff",
                flexShrink: 0,
              }}
            >
              {text}
            </Text>
          </Animated.View>
        </View>
      )}
    </View>
  );
}
