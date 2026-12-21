import { useRef } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import page from "../generated/puzzlePage.json";
import { receive, disconnect } from "../domain/scrambles/bridge";

const source = { ...page, baseUrl: "https://localhost/" };
export function PuzzleHost() {
  const ref = useRef<WebView<{}>>(null);
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
    >
      <WebView<{}>
        ref={ref}
        source={source}
        originWhitelist={["*"]}
        scrollEnabled={false}
        onMessage={(e) =>
          receive(JSON.parse(e.nativeEvent.data), (message) =>
            ref.current?.postMessage(JSON.stringify(message)),
          )
        }
        onContentProcessDidTerminate={() => {
          disconnect();
          ref.current?.reload();
        }}
        onError={disconnect}
      />
    </View>
  );
}
