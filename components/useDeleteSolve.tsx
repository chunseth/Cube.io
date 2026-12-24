import { useState } from "react";
import {
  ActionSheetIOS,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Solve, Store } from "../domain/models";
import { removeSolve, solveTitle } from "../domain/solveList";

const title = (solve: Solve) => `Delete this solve (${solveTitle(solve)})?`;
const message = "This can’t be undone.";
const deleteLabel = "Delete Solve";

export function useDeleteSolve(
  update: (fn: (s: Store) => Store) => void,
  onDeleted: () => void,
) {
  const [pending, setPending] = useState<Solve | null>(null);
  const cancel = () => setPending(null);
  const confirm = (solve: Solve) => {
    update((s) => removeSolve(s, solve.id));
    setPending(null);
    onDeleted();
  };
  const request = (solve: Solve) => {
    if (pending) return;
    Keyboard.dismiss();
    setPending(solve);
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: title(solve),
          message,
          options: [deleteLabel, "Cancel"],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
        },
        (index) => {
          if (index === 0) confirm(solve);
          else cancel();
        },
      );
    }
  };

  return {
    request,
    visible: !!pending,
    panel:
      Platform.OS !== "ios" && pending ? (
        <DeletePanel
          solve={pending}
          cancel={cancel}
          confirm={() => confirm(pending)}
        />
      ) : null,
  };
}

function DeletePanel({
  solve,
  cancel,
  confirm,
}: {
  solve: Solve;
  cancel: () => void;
  confirm: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="fade" onRequestClose={cancel}>
      <View
        style={[
          styles.backdrop,
          { paddingBottom: Math.max(12, insets.bottom) },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessible={false}
          onPress={cancel}
        />
        <View style={styles.panel}>
          <View style={styles.group}>
            <View style={styles.header}>
              <Text style={styles.title}>{title(solve)}</Text>
              <Text style={styles.message}>{message}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={confirm}
              style={buttonStyle}
            >
              <Text style={styles.delete}>{deleteLabel}</Text>
            </Pressable>
          </View>
          <View style={styles.group}>
            <Pressable
              accessibilityRole="button"
              onPress={cancel}
              style={buttonStyle}
            >
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const buttonStyle = ({ pressed }: { pressed: boolean }) => [
  styles.button,
  pressed && styles.pressed,
];
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "#00000066",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: 10,
  },
  panel: { width: "100%", maxWidth: 420, gap: 8 },
  group: { borderRadius: 16, overflow: "hidden", backgroundColor: "#2c2c2efc" },
  header: {
    alignItems: "center",
    padding: 16,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#ffffff30",
  },
  title: { fontSize: 14, fontWeight: "600", color: "#eeeeef" },
  message: { fontSize: 13, color: "#c7c7cc" },
  button: { minHeight: 56, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: "#ffffff20" },
  delete: { fontSize: 20, color: "#ff453a" },
  cancel: { fontSize: 20, fontWeight: "600", color: "#409cff" },
});
