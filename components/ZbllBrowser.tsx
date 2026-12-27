import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import catalog from "../content/zbll.json";
import { Store } from "../domain/models";
import { orderedSolutions } from "../domain/solutionOrder";
import { UpdateStore } from "../domain/achievements";
import { AlgorithmPreview } from "./AlgorithmAnimation";
import { CaseImage } from "./CubePreview";
import { Sheet } from "./common";
import { SetupMoves, SolutionList } from "./SolutionList";
import { useResponsiveLayout } from "./responsive";
import { color, ui } from "./theme";

type ZbllCase = (typeof catalog)[number]["groups"][number]["cases"][number];
export type ZbllView = { family?: string; group?: number };
const names: Record<string, string> = { S: "S · Sune", AS: "AS · Anti-Sune" };

export function ZbllBrowser({
  view,
  onChange,
  store,
  update,
  toggleLearned,
  bulk,
  learned,
}: {
  view: ZbllView;
  onChange: (view: ZbllView) => void;
  store: Store;
  update: UpdateStore;
  toggleLearned: (ids: string[]) => void;
  bulk: boolean;
  learned: ReadonlySet<string>;
}) {
  const { cardWidth } = useResponsiveLayout();
  const [item, setItem] = useState<ZbllCase>();
  const [preview, setPreview] = useState<string>();
  const family = catalog.find((f) => f.family === view.family);
  const group =
    view.group === undefined ? undefined : family?.groups[view.group];

  function progress(cases: ZbllCase[]) {
    return `${cases.filter((c) => learned.has(c.id)).length}/${cases.length} learned`;
  }
  function learnedControl(c: ZbllCase, compact = false) {
    const checked = learned.has(c.id);
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={`Mark ZBLL ${c.name} as learned`}
        onPress={() => toggleLearned([c.id])}
        style={[
          ui.row,
          {
            justifyContent: "center",
            minHeight: 44,
            minWidth: 44,
            flexWrap: "nowrap",
            gap: 6,
          },
          compact
            ? { position: "absolute", top: 0, right: 0 }
            : {
                ...ui.chip,
                marginBottom: 18,
                borderColor: checked ? color.green : color.line,
              },
        ]}
      >
        <Ionicons
          name={checked ? "checkmark-circle" : "ellipse-outline"}
          size={23}
          color={checked ? color.green : color.muted}
        />
        {!compact && (
          <Text style={[ui.text, checked && { color: color.green }]}>
            {checked ? "Learned" : "Mark as learned"}
          </Text>
        )}
      </Pressable>
    );
  }
  function tile(
    name: string,
    cases: ZbllCase[],
    onPress: () => void,
    c?: ZbllCase,
  ) {
    const count = cases.filter((item) => learned.has(item.id)).length;
    const checked = count === cases.length;
    const solutions = c && orderedSolutions(store, c);
    const caption = solutions
      ? solutions.length + " solutions"
      : `${count}/${cases.length} learned`;
    const state = checked || (count > 0 ? "mixed" : false);
    const saved =
      c && solutions?.some((a) => store.selected[c.id]?.includes(a));
    return (
      <View
        key={name}
        style={[
          ui.card,
          { width: cardWidth, padding: 0, marginBottom: 0 },
          (bulk || c) && checked && { borderColor: color.green },
        ]}
      >
        <Pressable
          accessibilityRole={bulk ? "checkbox" : "button"}
          accessibilityState={bulk ? { checked: state } : undefined}
          accessibilityLabel={`ZBLL ${name}, ${caption}${saved ? ", saved solution" : ""}`}
          onPress={
            bulk ? () => toggleLearned(cases.map((item) => item.id)) : onPress
          }
          style={{ alignItems: "center", padding: 12 }}
        >
          {c && (
            <Text style={[ui.text, { fontWeight: "600", marginBottom: 12 }]}>
              {name}
            </Text>
          )}
          <CaseImage
            setup={cases[0].setup}
            size={Math.min(112, cardWidth - 26)}
            oll={!family}
            cornersOnly={!!family && !group}
            label={`ZBLL ${name}`}
          />
          {!c && (
            <Text style={[ui.text, { marginTop: 10, fontWeight: "600" }]}>
              {name}
            </Text>
          )}
          <View style={[ui.row, { marginTop: c ? 10 : 4, gap: 4 }]}>
            {saved && (
              <Ionicons name="bookmark" size={13} color={color.accent} />
            )}
            <Text style={ui.badge}>{caption}</Text>
          </View>
          {bulk && (
            <Ionicons
              name={
                checked
                  ? "checkmark-circle"
                  : state === "mixed"
                    ? "remove-circle-outline"
                    : "ellipse-outline"
              }
              size={23}
              color={state ? color.green : color.muted}
              style={{ position: "absolute", top: 8, right: 8 }}
            />
          )}
        </Pressable>
        {!bulk && c && learnedControl(c, true)}
        {bulk && !c && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ZBLL ${name} ${family ? "cases" : "groups"}`}
            onPress={onPress}
            style={[
              ui.row,
              { justifyContent: "center", minHeight: 44, gap: 4 },
            ]}
          >
            <Text style={ui.badge}>
              {family ? "Open cases" : "Open groups"}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={color.accent} />
          </Pressable>
        )}
      </View>
    );
  }
  if (!family)
    return (
      <View style={{ marginTop: 18 }}>
        <Text style={ui.label}>ZBLL · 472 CASES</Text>
        <Text style={[ui.subtitle, { marginBottom: 16 }]}>
          {bulk
            ? "Select families to mark their cases as learned."
            : "With all four edges oriented, match the yellow corners."}
        </Text>
        <View style={ui.grid}>
          {catalog.map(({ family, groups }) =>
            tile(
              names[family] ?? family,
              groups.flatMap((g) => g.cases),
              () => onChange({ family }),
            ),
          )}
        </View>
        <Text style={[ui.subtitle, { marginTop: 18 }]}>
          Case numbers by Cubing.io. Preferred grips from Mold Brained ZBLL
          appear first.
        </Text>
      </View>
    );

  const prefix = family.family;
  const scopeName = group ? prefix + (Number(view.group) + 1) : prefix;
  const cases = group?.cases ?? family.groups.flatMap((g) => g.cases);
  return (
    <View style={{ marginTop: 12 }}>
      <View style={ui.between}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange(group ? { family: prefix } : {})}
          style={[ui.row, { minHeight: 44, gap: 4, flexWrap: "nowrap" }]}
        >
          <Ionicons name="chevron-back" size={18} color={color.accent} />
          <Text style={[ui.text, { color: color.accent }]}>
            {group ? prefix + " groups" : "All families"}
          </Text>
        </Pressable>
        <Text style={ui.text}>
          {scopeName} · {progress(cases)}
        </Text>
      </View>
      <Text style={[ui.subtitle, { marginVertical: 12 }]}>
        {bulk
          ? group
            ? "Select cases to mark as learned."
            : "Select corner groups to mark their cases as learned."
          : group
            ? "Match the four side edges relative to the corners."
            : "Match the corner colors. Gray stickers hide the edges."}
      </Text>
      <View style={ui.grid}>
        {group
          ? group.cases.map((c) => tile(c.name, [c], () => setItem(c), c))
          : family.groups.map((g, i) =>
              tile(prefix + (i + 1), g.cases, () =>
                onChange({ family: prefix, group: i }),
              ),
            )}
      </View>
      {item && (
        <Sheet
          title={`ZBLL ${item.name}`}
          closeLabel="Done"
          onClose={() => {
            setPreview(undefined);
            setItem(undefined);
          }}
          overlay={
            preview && (
              <AlgorithmPreview
                title={item.name}
                type="ZBLL"
                algorithm={preview}
                onClose={() => setPreview(undefined)}
              />
            )
          }
        >
          <View style={{ alignItems: "center", marginBottom: 20 }}>
            <CaseImage
              setup={item.setup}
              size={182}
              oll={false}
              label={`ZBLL ${item.name}`}
            />
          </View>
          {learnedControl(item)}
          <SolutionList
            item={{ ...item, type: "ZBLL" }}
            store={store}
            update={update}
            play={setPreview}
          />
          <SetupMoves moves={item.setup} />
        </Sheet>
      )}
    </View>
  );
}
