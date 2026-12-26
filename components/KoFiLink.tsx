import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { color, ui } from "./theme";

const url = "https://ko-fi.com/sethchun";

export function KoFiLink({ onOpen }: { onOpen?: () => void }) {
  const [failed, setFailed] = useState(false);
  async function open() {
    try {
      await Linking.openURL(url);
      setFailed(false);
      onOpen?.();
    } catch {
      setFailed(true);
    }
  }
  return (
    <View>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Support Seth on Ko-fi"
        onPress={open}
        style={({ pressed }) => [
          ui.button,
          ui.row,
          { flexWrap: "nowrap", opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <Ionicons name="cafe-outline" size={24} color={color.accent} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={ui.buttonText}>Support Seth on Ko-fi</Text>
          <Text style={[ui.text, { color: color.accent, fontSize: 13 }]}>
            {url.slice("https://".length)}
          </Text>
        </View>
        <Ionicons name="open-outline" size={18} color={color.accent} />
      </Pressable>
      {failed && (
        <Text
          selectable
          accessibilityRole="alert"
          style={[ui.error, { marginTop: 8 }]}
        >
          Couldn’t open Ko-fi. Copy this link into your browser. {url}
        </Text>
      )}
    </View>
  );
}
