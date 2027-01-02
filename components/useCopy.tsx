import { useEffect, useState } from "react";
import {
  type AccessibilityActionEvent,
  AccessibilityInfo,
  Platform,
  Text,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { color, ui } from "./theme";

export function useCopy(scope?: string | null) {
  const [notice, setNotice] = useState<{ message: string } | null>(null);
  useEffect(() => setNotice(null), [scope]);
  useEffect(() => {
    if (!notice) return;
    if (Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(notice.message);
    const timeout = setTimeout(() => setNotice(null), 1800);
    return () => clearTimeout(timeout);
  }, [notice]);

  const copy = async (text: string, success: string) => {
    try {
      if (await Clipboard.setStringAsync(text)) {
        setNotice({ message: success });
        return;
      }
    } catch {
      // Clipboard writes can reject or resolve to false on web.
    }
    setNotice({ message: "Couldn’t copy. Please try again." });
  };

  const holdToCopy = (scramble: string) => {
    const copyScramble = () => void copy(scramble, "Scramble copied.");
    return {
      onLongPress: copyScramble,
      accessibilityHint: "Touch and hold to copy the scramble",
      accessibilityActions: [{ name: "copy", label: "Copy scramble" }],
      onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) => {
        if (nativeEvent.actionName === "copy") copyScramble();
      },
    };
  };

  const feedback = notice && (
    <View
      pointerEvents="none"
      style={[
        ui.chip,
        {
          position: "absolute",
          bottom: 32,
          alignSelf: "center",
          borderColor: color.accent,
        },
      ]}
    >
      <Text accessibilityLiveRegion="polite" style={ui.text}>
        {notice.message}
      </Text>
    </View>
  );
  return { copy, holdToCopy, feedback };
}
