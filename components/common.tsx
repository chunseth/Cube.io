import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useResponsiveLayout } from "./responsive";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useReducedMotion } from "react-native-reanimated";
import {
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Animated,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ui, color } from "./theme";
import { AchievementBanner } from "./Achievements";
export function Button({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={[ui.button, disabled && { opacity: 0.4 }]}
    >
      <Text style={ui.buttonText}>{title}</Text>
    </Pressable>
  );
}
export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      onTouchEnd={(event) => event.stopPropagation()}
      onPress={onPress}
      style={[
        ui.button,
        {
          alignSelf: "flex-start",
          flexDirection: "row",
          gap: 8,
          minHeight: 48,
          paddingVertical: 8,
          borderWidth: 1,
          borderColor: color.accent,
        },
      ]}
    >
      <Text style={[ui.buttonText, { fontSize: 26 }]}>‹</Text>
      <Text style={[ui.label, { marginBottom: 0, fontSize: 14 }]}>Back</Text>
    </Pressable>
  );
}
type SheetProps = {
  title: string;
  closeLabel?: string;
  overlay?: React.ReactNode;
  children: React.ReactNode;
  onClose: () => void;
};

const SheetScroll = createContext<{
  reveal: (bottom: number) => void;
  focused: React.RefObject<(() => void) | null>;
} | null>(null);

// A direct child of a sheet. Stop at the submit button, even when reference
// material follows the form. Only focus and layout changes trigger scrolling.
export function SheetForm({
  children,
}: {
  children: (input: {
    onFocus: () => void;
    onBlur: () => void;
  }) => React.ReactNode;
}) {
  const sheet = useContext(SheetScroll);
  const bottom = useRef(0);
  const reveal = useCallback(() => {
    if (bottom.current) sheet?.reveal(bottom.current);
  }, [sheet]);
  useEffect(
    () => () => {
      if (sheet?.focused.current === reveal) sheet.focused.current = null;
    },
    [sheet, reveal],
  );
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        const previous = bottom.current;
        bottom.current = layout.y + layout.height;
        if (
          sheet?.focused.current === reveal ||
          (previous && bottom.current > previous)
        )
          reveal();
      }}
    >
      {children({
        onFocus: () => {
          if (sheet) sheet.focused.current = reveal;
          reveal();
        },
        onBlur: () => {
          if (sheet?.focused.current === reveal) sheet.focused.current = null;
        },
      })}
    </View>
  );
}

function SheetDetail(props: SheetProps) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reducedMotion]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <SheetLayer {...props} />
    </Animated.View>
  );
}

export function Sheet({
  detail,
  ...props
}: SheetProps & { detail?: SheetProps }) {
  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={detail?.onClose ?? props.onClose}
    >
      <SheetLayer {...props} covered={!!detail} />
      {detail && <SheetDetail {...detail} />}
      <AchievementBanner />
    </Modal>
  );
}

function SheetLayer({
  overlay,
  closeLabel = "Cancel",
  title,
  children,
  onClose,
  covered = false,
}: SheetProps & { covered?: boolean }) {
  const layout = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const height = useRef(0);
  const focused = useRef<(() => void) | null>(null);
  const formScroll = useMemo(
    () => ({
      focused,
      reveal(bottom: number) {
        if (height.current)
          scroll.current?.scrollTo({
            y: Math.max(0, bottom - height.current),
            animated: true,
          });
      },
    }),
    [],
  );
  useEffect(() => {
    const keyboard = Keyboard.addListener("keyboardDidShow", () =>
      focused.current?.(),
    );
    return () => keyboard.remove();
  }, []);
  const scrollAtTop = useRef(true);
  const dragStartedAtTop = useRef(false);
  const dismissing = useRef(false);
  const sheetY = useRef(new Animated.Value(0)).current;
  const dismiss = () => {
    if (dismissing.current) return;
    dismissing.current = true;
    Animated.timing(sheetY, {
      toValue: 700,
      duration: 180,
      useNativeDriver: true,
    }).start(onClose);
  };
  const pull = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          scrollAtTop.current &&
          gesture.dy > 12 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_event, gesture) => {
          sheetY.setValue(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > 60 || gesture.vy > 0.5) {
            dismiss();
          } else {
            Animated.spring(sheetY, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () =>
          Animated.spring(sheetY, {
            toValue: 0,
            useNativeDriver: true,
          }).start(),
        onPanResponderTerminationRequest: () => false,
      }),
    [onClose, sheetY],
  );
  return (
    <View
      style={{ flex: 1 }}
      pointerEvents={covered ? "none" : "auto"}
      aria-hidden={covered}
      {...(Platform.OS === "web" && covered ? { inert: true } : {})}
    >
      <KeyboardAvoidingView
        enabled={!covered}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          backgroundColor: "#00000088",
          justifyContent: layout.wide ? "center" : "flex-end",
          paddingTop: insets.top,
          paddingHorizontal: layout.wide ? 32 : 0,
          paddingBottom: layout.wide ? Math.max(24, insets.bottom) : 0,
        }}
      >
        <Pressable
          accessibilityLabel="Close dialog"
          style={
            layout.wide
              ? { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }
              : { flex: 1 }
          }
          onPress={onClose}
        />
        <Animated.View
          {...pull.panHandlers}
          style={{
            backgroundColor: color.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            padding: layout.padding,
            paddingBottom: layout.padding + (layout.wide ? 0 : insets.bottom),
            borderRadius: layout.wide ? 28 : undefined,
            maxHeight: "88%",
            width: "100%",
            maxWidth: 760,
            alignSelf: "center",
            transform: [{ translateY: sheetY }],
          }}
        >
          <View style={[ui.between, { marginBottom: 22 }]}>
            <Text style={[ui.title, { fontSize: 22, flexShrink: 1 }]}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: 8,
              }}
            >
              <Text style={ui.badge}>{closeLabel}</Text>
            </Pressable>
          </View>
          <ScrollView
            ref={scroll}
            onLayout={({ nativeEvent: { layout } }) => {
              height.current = layout.height;
              focused.current?.();
            }}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onScroll={(event) => {
              const offset = event.nativeEvent.contentOffset.y;
              scrollAtTop.current = offset <= 1;
              // iOS may give the ScrollView the gesture before PanResponder
              // can capture it. Handle that first pull through its bounce too.
              if (dragStartedAtTop.current && offset < -60) dismiss();
            }}
            onScrollBeginDrag={(event) => {
              scrollAtTop.current = event.nativeEvent.contentOffset.y <= 1;
              dragStartedAtTop.current = scrollAtTop.current;
            }}
            onScrollEndDrag={() => {
              dragStartedAtTop.current = false;
            }}
            scrollEventThrottle={16}
          >
            <SheetScroll.Provider value={formScroll}>
              {children}
            </SheetScroll.Provider>
          </ScrollView>
        </Animated.View>
        {overlay}
      </KeyboardAvoidingView>
    </View>
  );
}
export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: "48%", paddingVertical: 16 }}>
      <Text style={{ fontFamily: "Digital", fontSize: 28, color: color.ink }}>
        {value}
      </Text>
      <Text style={[ui.label, { marginTop: 8, marginBottom: 0 }]}>{label}</Text>
    </View>
  );
}
