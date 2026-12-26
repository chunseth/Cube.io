import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import catalog from "../content/zbll.json";
import type { Store } from "../domain/models";
import { best, formatTime } from "../domain/statistics";
import type { ZbllView } from "./ZbllBrowser";
import {
  zbllExecutions,
  zbllSet,
  zbllPracticeSet,
  ZbllSet,
} from "../domain/zbllTraining";
import { BackButton, Button } from "./common";
import { CaseImage } from "./CubePreview";
import { useResponsiveLayout } from "./responsive";
import { color, ui } from "./theme";

export function ZbllTrainer({
  store,
  update,
  start,
  back,
  manageCases,
  history,
}: {
  store: Store;
  update: (fn: (s: Store) => Store) => void;
  start: (set: ZbllSet) => void;
  back: () => void;
  manageCases: (view: ZbllView) => void;
  history: () => void;
}) {
  const layout = useResponsiveLayout();
  const learnedOnly = store.preferences.zbllLearnedOnly ?? true;
  const scope = zbllSet(store.preferences.zbllSet);
  const selected = zbllPracticeSet(scope.id, store.learned, learnedOnly);
  const learned = new Set(store.learned);
  const family = catalog.find(
    (f) => f.family === scope.cases[0].family && scope.id !== "all",
  );
  function openAlgorithms() {
    const group =
      family?.groups.findIndex(
        (_, i) => family.family + (i + 1) === scope.id,
      ) ?? -1;
    manageCases({
      family: family?.family,
      group: group >= 0 ? group : undefined,
    });
  }
  const attempts = zbllExecutions(selected.cases, store.attempts);
  const practiced = new Set(attempts.map((a) => a.caseId)).size;
  const columns = layout.wide ? 8 : 4;
  const width = Math.floor(
    (layout.width - 2 * layout.padding - 8 * (columns - 1)) / columns,
  );
  const size = Math.min(width - 10, layout.wide ? 72 : 60);
  function option(key: string, label: string, setup?: string, group = false) {
    const checked = group
      ? selected.id === key
      : (family?.family ?? "all") === key;
    const members = zbllSet(key).cases;
    const count = members.filter((c) => learned.has(c.id)).length;
    return (
      <Pressable
        key={key}
        accessibilityRole="radio"
        accessibilityState={{ checked }}
        accessibilityValue={{ text: `${count} of ${members.length} learned` }}
        accessibilityLabel={
          setup
            ? group
              ? `Corner group ${label}`
              : `${label} family`
            : group
              ? "All corner groups"
              : "All families"
        }
        onPress={() =>
          update((s) => ({
            ...s,
            preferences: { ...s.preferences, zbllSet: key },
          }))
        }
        style={[
          ui.chip,
          {
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 2,
            paddingVertical: 7,
            gap: 6,
            width,
          },
          checked && ui.selected,
        ]}
      >
        {setup ? (
          <CaseImage
            setup={setup}
            size={size}
            oll={!group}
            cornersOnly={group}
            label={label}
          />
        ) : (
          <View style={{ height: size, justifyContent: "center" }}>
            <Ionicons
              name="grid-outline"
              size={28}
              color={checked ? color.accent : color.muted}
            />
          </View>
        )}
        <Text style={[ui.buttonText, checked && { color: color.accent }]}>
          {label}
        </Text>
        {learnedOnly && (
          <Text style={ui.badge}>
            {count}/{members.length}
          </Text>
        )}
      </Pressable>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[ui.page, layout.page, { paddingBottom: 18 }]}
      >
        <View style={ui.between}>
          <BackButton onPress={back} />
          <Pressable
            accessibilityRole="button"
            onPress={history}
            style={[ui.row, { minHeight: 44, gap: 6, flexWrap: "nowrap" }]}
          >
            <Ionicons name="time-outline" size={18} color={color.accent} />
            <Text style={[ui.text, { color: color.accent }]}>
              Practice history
            </Text>
          </Pressable>
        </View>
        <Text style={[ui.title, { marginTop: 18 }]}>ZBLL Trainer</Text>
        <Text style={[ui.subtitle, { marginTop: 6, marginBottom: 20 }]}>
          Pick a family, then choose a corner group or practice the whole
          family.
        </Text>
        <View style={[ui.between, { marginBottom: 16 }]}>
          <View style={[ui.row, { flexWrap: "nowrap" }]}>
            <Switch
              accessibilityLabel="Learned only"
              value={learnedOnly}
              trackColor={{ false: color.line, true: color.accent }}
              onValueChange={(v) =>
                update((s) => ({
                  ...s,
                  preferences: { ...s.preferences, zbllLearnedOnly: v },
                }))
              }
            />
            <Text style={ui.text}>Learned only</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={openAlgorithms}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={[ui.text, { color: color.accent }]}>Manage cases</Text>
          </Pressable>
        </View>
        <Text style={ui.label}>FAMILY</Text>
        <View style={[ui.grid, { gap: 8 }]} accessibilityRole="radiogroup">
          {option("all", "All")}
          {catalog.map((f) =>
            option(f.family, f.family, f.groups[0].cases[0].setup),
          )}
        </View>
        {family && (
          <>
            <Text style={[ui.label, { marginTop: 20 }]}>CORNER GROUP</Text>
            <View style={[ui.grid, { gap: 8 }]} accessibilityRole="radiogroup">
              {option(family.family, "All", undefined, true)}
              {family.groups.map((g, i) => {
                const key = family.family + (i + 1);
                return option(key, key, g.cases[0].setup, true);
              })}
            </View>
          </>
        )}
        <Text style={[ui.subtitle, { marginTop: 18 }]}>
          Each case appears once per shuffle. Scramble with yellow on top and
          green in front.
        </Text>
      </ScrollView>
      <View
        style={[
          layout.page,
          {
            paddingVertical: 14,
            gap: 12,
            borderTopWidth: 1,
            borderTopColor: color.line,
          },
        ]}
      >
        {selected.cases.length === 0 ? (
          <>
            <Text style={ui.subtitle}>
              No learned cases in this set. Mark cases in Algorithms or turn off
              Learned only.
            </Text>
            <Button title="Mark cases in Algorithms" onPress={openAlgorithms} />
          </>
        ) : (
          <>
            <View style={ui.between}>
              <Text style={ui.text}>
                {practiced}/{selected.cases.length} cases practiced
              </Text>
              <Text style={[ui.text, { color: color.accent }]}>
                PB {formatTime(best(attempts))}
              </Text>
            </View>
            <Button
              title={`Start execution · ${selected.name} · ${selected.cases.length} ${selected.cases.length === 1 ? "case" : "cases"}`}
              onPress={() => start(selected)}
            />
          </>
        )}
      </View>
    </View>
  );
}
