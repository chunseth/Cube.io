import { useResponsiveLayout } from "./responsive";
import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { AlgorithmPreview } from "./AlgorithmAnimation";
import { ZbllBrowser, ZbllView } from "./ZbllBrowser";
import { zbllCases, zbllSet } from "../domain/zbllTraining";
import { KoFiLink } from "./KoFiLink";
import {
  Platform,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { selectSolution } from "../domain/solutionOrder";
import { SetupMoves, SolutionList } from "./SolutionList";
import { Case, Store } from "../domain/models";
import { UpdateStore } from "../domain/achievements";
import { best, formatTime } from "../domain/statistics";
import { recognitionReady, validateContent } from "../domain/content";
import { CaseImage, CubePreview } from "./CubePreview";
import { Button, Sheet } from "./common";
import { color, ui } from "./theme";
export type AlgorithmViewState = {
  zbll?: ZbllView;
  type: "OLL" | "PLL";
  families: "two-look" | string[];
  pbSort: "fastest" | "slowest" | null;
};
type Props = {
  guided?: boolean;
  store: Store;
  update: UpdateStore;
  onExecution: (c: Case) => void;
  onRecognition: (c: Case) => void;
  initialCase?: Case;
  initialView?: AlgorithmViewState;
  onViewChange?: (view: AlgorithmViewState) => void;
  onCloseCase?: () => void;
};
function applyLearnedChanges(
  ids: string[],
  changes: Map<string, boolean> | null,
) {
  const learned = new Set(ids);
  changes?.forEach((value, id) => {
    if (value) learned.add(id);
    else learned.delete(id);
  });
  return learned;
}
export function Algorithms({
  guided,
  store,
  update,
  onExecution,
  onRecognition,
  initialCase,
  initialView,
  onViewChange,
  onCloseCase,
}: Props) {
  const layout = useResponsiveLayout();
  const [preview, setPreview] = useState<{
    algorithm: string;
    type: "OLL" | "PLL";
  } | null>(null);
  const [zbll, setZbll] = useState(initialView?.zbll);
  const [showSupport, setShowSupport] = useState(false);
  const [type, setType] = useState<"OLL" | "PLL">(initialView?.type ?? "OLL"),
    [families, setFamilies] = useState<AlgorithmViewState["families"]>(
      initialView?.families ?? [],
    ),
    [pbSort, setPbSort] = useState<"fastest" | "slowest" | null>(
      initialView?.pbSort ?? null,
    ),
    [sortPicker, setSortPicker] = useState(false),
    [settings, setSettings] = useState(false),
    [bulkChanges, setBulkChanges] = useState<Map<string, boolean> | null>(null);
  const bulk = bulkChanges !== null;
  const [caseId, setCaseId] = useState<string | null>(initialCase?.id ?? null),
    [custom, setCustom] = useState("");
  const [editor, setEditor] = useState(false),
    [json, setJson] = useState(""),
    [error, setError] = useState("");
  const item = store.cases.find((c) => c.id === caseId);
  useEffect(() => {
    onViewChange?.({ type, families, pbSort, zbll });
  }, [type, families, pbSort, zbll, onViewChange]);
  const executionPb = (caseId: string) =>
    best(
      store.attempts.filter(
        (attempt) => attempt.caseId === caseId && attempt.mode === "execution",
      ),
    );
  function toggleLearned(ids: string[]) {
    if (bulk) {
      setBulkChanges((draft) => {
        if (!draft) return null;
        const selected = applyLearnedChanges(store.learned, draft);
        const value = !ids.every((id) => selected.has(id));
        const next = new Map(draft);
        for (const id of ids) {
          if (value === store.learned.includes(id)) next.delete(id);
          else next.set(id, value);
        }
        return next;
      });
      return;
    }
    update(
      (s) => ({
        ...s,
        learned: ids.every((id) => s.learned.includes(id))
          ? s.learned.filter((id) => !ids.includes(id))
          : [...new Set([...s.learned, ...ids])],
      }),
      { learning: "learn" },
    );
  }
  const setGroupLearned = (ids: string[], value: boolean) =>
    update(
      (s) => ({
        ...s,
        learned: value
          ? [...new Set([...s.learned, ...ids])]
          : s.learned.filter((id) => !ids.includes(id)),
      }),
      { learning: "setup" },
    );
  const openEditor = () => {
    setJson(JSON.stringify({ version: 1, cases: store.cases }, null, 2));
    setError("");
    setEditor(true);
  };
  const casesForType = store.cases.filter((c) => c.type === type);
  const twoLookIds = casesForType.filter((c) => c.twoLook).map((c) => c.id);
  const showPreset =
    !zbll &&
    families === "two-look" &&
    !bulk &&
    !store.preferences.twoLookPrompted?.includes(type) &&
    twoLookIds.some((id) => !store.learned.includes(id));
  function answerPreset(learn: boolean) {
    update(
      (s) => ({
        ...s,
        learned: learn
          ? [...new Set([...s.learned, ...twoLookIds])]
          : s.learned,
        preferences: {
          ...s.preferences,
          twoLookPrompted: [...(s.preferences.twoLookPrompted ?? []), type],
        },
      }),
      { learning: "setup" },
    );
  }
  const allFamilies =
    type === "OLL"
      ? [...new Set(casesForType.map((c) => c.family))]
      : ["A", "E", "F", "G", "H", "J", "N", "R", "T", "U", "V", "Y", "Z"];
  const categoryKey = (value: string) => value;
  const familyLabel = (value: string) =>
    type === "OLL" ? value.replace(/\s*shapes?\b/gi, "").trim() : value;
  function isSelected(name: string) {
    if (families === "two-look") return name === "two-look";
    return name === "all" ? !families.length : families.includes(name);
  }
  function toggleFamily(name: string) {
    setFamilies((current) => {
      if (name === "all") return [];
      if (name === "two-look") return current === "two-look" ? [] : "two-look";
      if (current === "two-look") return [name];
      return current.includes(name)
        ? current.filter((value) => value !== name)
        : [...current, name];
    });
  }
  const visible = casesForType.filter((c) =>
    families === "two-look"
      ? c.twoLook
      : !families.length ||
        families.includes(type === "OLL" ? c.family : c.name[0]),
  );
  const groups =
    type === "OLL"
      ? [...new Set(visible.map((c) => c.family))]
      : allFamilies.filter((group) =>
          visible.some((c) => c.name.startsWith(categoryKey(group))),
        );
  const sortByPb = (cases: Case[]) =>
    [...cases].sort((a, b) => {
      const aPb = executionPb(a.id);
      const bPb = executionPb(b.id);
      if (aPb === null) return bPb === null ? a.name.localeCompare(b.name) : 1;
      if (bPb === null) return -1;
      return pbSort === "fastest" ? aPb - bPb : bPb - aPb;
    });
  const caseGroups = pbSort
    ? [
        {
          title: `PB · ${pbSort === "fastest" ? "fastest first" : "slowest first"}`,
          cases: sortByPb(visible),
        },
      ]
    : groups.map((group) => ({
        title: type === "OLL" ? group : `${group} Perms`,
        cases: visible.filter((c) =>
          type === "OLL"
            ? c.family === group
            : c.name.startsWith(categoryKey(group)),
        ),
      }));
  useEffect(() => {
    if (!zbll || store.preferences.zbllSupportSeen) return;
    setShowSupport(true);
    update((s) => ({
      ...s,
      preferences: { ...s.preferences, zbllSupportSeen: true },
    }));
  }, [zbll, store.preferences.zbllSupportSeen, update]);
  function openTrainerSet(next: "OLL" | "PLL") {
    setZbll(undefined);
    setType(next);
    setFamilies([]);
    setPbSort(null);
  }
  const learned = applyLearnedChanges(store.learned, bulkChanges);
  const zbllScope =
    zbll &&
    zbllSet(
      zbll.group === undefined
        ? zbll.family
        : `${zbll.family}${zbll.group + 1}`,
    );
  const tabStyle = {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 4,
  };
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        key={zbll ? `zbll-${zbll.family}-${zbll.group}` : type}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          ui.page,
          layout.page,
          bulk && { paddingBottom: 96 },
        ]}
      >
        <View style={ui.between}>
          <Text style={ui.title}>Algorithms</Text>
          {!bulk && (
            <Pressable
              accessibilityRole="button"
              disabled={guided}
              onPress={() => setSettings(true)}
              style={ui.chip}
              accessibilityLabel="Learning settings"
            >
              <Ionicons
                name="settings-outline"
                size={21}
                color={color.accent}
              />
            </Pressable>
          )}
        </View>
        <View style={[ui.row, { alignItems: "stretch", marginTop: 20 }]}>
          {(["OLL", "PLL"] as const).map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: !zbll && type === t }}
              onPress={() => openTrainerSet(t)}
              style={[ui.chip, tabStyle, !zbll && type === t && ui.selected]}
            >
              <Text style={ui.text}>
                {t} ·{" "}
                {
                  store.cases.filter((c) => c.type === t && learned.has(c.id))
                    .length
                }
                /{t === "OLL" ? 57 : 21}
              </Text>
            </Pressable>
          ))}
          {!guided && (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: !!zbll }}
              onPress={() => setZbll({})}
              style={[ui.chip, tabStyle, zbll && ui.selected]}
            >
              <Text
                style={[
                  ui.text,
                  {
                    fontSize: layout.width < 410 ? 12 : 14,
                    textAlign: "center",
                  },
                ]}
              >
                ZBLL · {zbllCases.filter((c) => learned.has(c.id)).length}/
                {zbllCases.length}
              </Text>
            </Pressable>
          )}
        </View>
        {zbll && (
          <ZbllBrowser
            view={zbll}
            onChange={setZbll}
            toggleLearned={toggleLearned}
            bulk={bulk}
            learned={learned}
            store={store}
            update={update}
          />
        )}
        {!guided && !zbll && (
          <View style={[ui.row, { marginTop: 12, flexWrap: "nowrap" }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter and sort algorithms"
              onPress={() => setSortPicker(true)}
              style={[ui.chip, ui.row, { flex: 1, flexWrap: "nowrap" }]}
            >
              <Ionicons name="options-outline" size={20} color={color.accent} />
              <Text numberOfLines={1} style={[ui.text, { flex: 1 }]}>
                {families === "two-look"
                  ? "2-look " + type
                  : !families.length
                    ? "All " + type
                    : families.length === 1
                      ? familyLabel(families[0])
                      : `${families.length} families`}
                {pbSort
                  ? " · " +
                    (pbSort === "fastest" ? "Fastest first" : "Slowest first")
                  : ""}
              </Text>
              <Ionicons name="chevron-down" size={16} color={color.muted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`2-look ${type}`}
              accessibilityHint={
                families === "two-look"
                  ? `Shows all ${type} cases`
                  : `Shows only 2-look ${type} cases`
              }
              accessibilityState={{ selected: families === "two-look" }}
              style={[
                ui.chip,
                { justifyContent: "center" },
                families === "two-look" && ui.selected,
              ]}
              onPress={() =>
                setFamilies(families === "two-look" ? [] : "two-look")
              }
            >
              <Text style={ui.text}>2-look</Text>
            </Pressable>
          </View>
        )}
        {showPreset && (
          <View style={{ gap: 8, marginTop: 14 }}>
            <Button
              title={"I know all 2-look " + type + " algorithms"}
              onPress={() => answerPreset(true)}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => answerPreset(false)}
              style={{ alignItems: "center", padding: 12 }}
            >
              <Text style={ui.subtitle}>I’ll choose individual cases</Text>
            </Pressable>
          </View>
        )}
        {sortPicker && (
          <Sheet
            title={"Filter " + type}
            closeLabel="Done"
            onClose={() => setSortPicker(false)}
          >
            <Text style={[ui.text, { marginBottom: 10 }]}>
              Select one or more families
            </Text>
            <View style={ui.grid}>
              {["all", "two-look", ...allFamilies].map((name) => (
                <Pressable
                  key={name}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected(name) }}
                  onPress={() => toggleFamily(name)}
                  style={[
                    ui.chip,
                    { justifyContent: "center" },
                    isSelected(name) && ui.selected,
                  ]}
                >
                  <Text style={ui.text}>
                    {name === "all"
                      ? "All " + type
                      : name === "two-look"
                        ? "2-look"
                        : familyLabel(name)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={[ui.text, { marginTop: 22, marginBottom: 10 }]}>
              Sort by
            </Text>
            <View style={ui.grid}>
              {([null, "fastest", "slowest"] as const).map((sort) => (
                <Pressable
                  key={sort ?? "default"}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: pbSort === sort }}
                  onPress={() => setPbSort(sort)}
                  style={[
                    ui.chip,
                    { justifyContent: "center" },
                    pbSort === sort && ui.selected,
                  ]}
                >
                  <Text style={ui.text}>
                    {sort === null
                      ? "Family"
                      : sort === "fastest"
                        ? "Fastest PB"
                        : "Slowest PB"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Sheet>
        )}
        {!zbll &&
          caseGroups.map((group) => (
            <View key={group.title} style={{ marginTop: 18 }}>
              <Text style={[ui.label, { fontSize: 15, marginBottom: 8 }]}>
                {group.title}
              </Text>
              <View style={ui.grid}>
                {group.cases.map((c) => (
                  <Pressable
                    key={c.id}
                    accessibilityRole="button"
                    onPress={() =>
                      bulk || guided ? toggleLearned([c.id]) : setCaseId(c.id)
                    }
                    style={[
                      ui.card,
                      {
                        width: layout.cardWidth,
                        alignItems: "center",
                        padding: c.type === "OLL" ? 12 : 16,
                        marginBottom: c.type === "OLL" ? 4 : 14,
                      },
                      learned.has(c.id) && {
                        borderColor: color.green,
                      },
                    ]}
                  >
                    <CaseImage
                      setup={c.setup}
                      oll={c.type === "OLL"}
                      imageId={c.imageId}
                      size={Math.min(104, layout.cardWidth - 34)}
                    />
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Mark ${c.name} as learned`}
                      accessibilityState={{
                        checked: learned.has(c.id),
                      }}
                      onPress={() => toggleLearned([c.id])}
                      hitSlop={8}
                      style={{ position: "absolute", top: 8, right: 8 }}
                    >
                      <Ionicons
                        name={
                          learned.has(c.id)
                            ? "checkmark-circle"
                            : "ellipse-outline"
                        }
                        size={23}
                        color={
                          learned.has(c.id)
                            ? color.green
                            : guided
                              ? color.accent
                              : color.muted
                        }
                      />
                    </Pressable>
                    <Text
                      style={[ui.text, { marginTop: 14, fontWeight: "600" }]}
                    >
                      {c.name}
                      {learned.has(c.id) ? " ✓" : ""}
                    </Text>
                    <Text style={[ui.badge, { marginTop: 4 }]}>
                      PB {formatTime(executionPb(c.id))}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
      </ScrollView>
      {showSupport && (
        <Sheet
          title="Support Cubing.io"
          closeLabel="Not now"
          onClose={() => setShowSupport(false)}
        >
          <Text style={[ui.subtitle, { marginBottom: 18 }]}>
            If the ZBLL library helps you learn a new case, you can buy me a
            coffee on Ko-fi. Thanks for using Cubing.io!
          </Text>
          <KoFiLink onOpen={() => setShowSupport(false)} />
          <Text style={[ui.subtitle, { marginTop: 12, fontSize: 13 }]}>
            You can also find this link in Timer settings.
          </Text>
        </Sheet>
      )}
      {bulk && (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            padding: 14,
            backgroundColor: color.surface,
            borderTopWidth: 1,
            borderColor: color.line,
          }}
        >
          <View style={ui.row}>
            <View style={{ flex: 1 }}>
              <Button
                title="Save"
                onPress={() => {
                  update(
                    (s) => ({
                      ...s,
                      learned: [...applyLearnedChanges(s.learned, bulkChanges)],
                    }),
                    { learning: "setup" },
                  );
                  setBulkChanges(null);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" onPress={() => setBulkChanges(null)} />
            </View>
          </View>
        </View>
      )}
      {item && (
        <Sheet
          title={item.name}
          overlay={
            preview && (
              <AlgorithmPreview
                title={item.name}
                algorithm={preview.algorithm}
                type={preview.type}
                onClose={() => setPreview(null)}
              />
            )
          }
          onClose={() => {
            setPreview(null);
            setCaseId(null);
            onCloseCase?.();
          }}
        >
          {item.type === "OLL" && (
            <Text style={ui.subtitle}>
              {item.family}
              {item.twoLook ? " · 2-look" : ""}
            </Text>
          )}
          {item.setup ? (
            <View style={{ alignItems: "center", marginVertical: 24 }}>
              <CaseImage
                setup={item.setup}
                oll={item.type === "OLL"}
                size={224}
                imageId={item.imageId}
              />
            </View>
          ) : (
            <View style={[ui.card, { marginTop: 20 }]}>
              <Text style={ui.subtitle}>
                Case visuals and training unlock when you add this case’s setup
                in the content editor.
              </Text>
            </View>
          )}
          <View
            style={{
              width: "100%",
              maxWidth: 600,
              alignSelf: "center",
              marginTop: 16,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                store.learned.includes(item.id) ? "Learned" : "Unlearned"
              }
              onPress={() => toggleLearned([item.id])}
              style={[
                ui.button,
                {
                  width: "100%",
                  backgroundColor: store.learned.includes(item.id)
                    ? color.green
                    : color.red,
                },
              ]}
            >
              <Text style={ui.buttonText}>
                {store.learned.includes(item.id) ? "✓ Learned" : "Unlearned"}
              </Text>
            </Pressable>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 10,
                gap: 16,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Practice this Case"
                disabled={!item.setup}
                onPress={() => onExecution(item)}
                style={[
                  ui.button,
                  { width: "47%", maxWidth: 240 },
                  !item.setup && { opacity: 0.4 },
                ]}
              >
                <Text style={ui.buttonText}>Practice this Case</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Practice Recognizing"
                disabled={!recognitionReady(item, store.cases)}
                onPress={() => onRecognition(item)}
                style={[
                  ui.button,
                  { width: "47%", maxWidth: 240 },
                  !recognitionReady(item, store.cases) && { opacity: 0.4 },
                ]}
              >
                <Text style={ui.buttonText}>Practice Recognizing</Text>
              </Pressable>
            </View>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 8,
              }}
            >
              <Text
                style={[
                  ui.subtitle,
                  { width: "47%", maxWidth: 240, textAlign: "center" },
                ]}
              >
                PB{" "}
                {formatTime(
                  best(
                    store.attempts.filter(
                      (a) => a.caseId === item.id && a.mode === "execution",
                    ),
                  ),
                )}
              </Text>
              <Text
                style={[
                  ui.subtitle,
                  { width: "47%", maxWidth: 240, textAlign: "center" },
                ]}
              >
                PB{" "}
                {formatTime(
                  best(
                    store.attempts.filter(
                      (a) =>
                        a.caseId === item.id &&
                        a.mode !== "execution" &&
                        a.correct,
                    ),
                  ),
                )}
              </Text>
            </View>
          </View>
          <SolutionList
            item={item}
            store={store}
            update={update}
            play={(algorithm) => setPreview({ algorithm, type: item.type })}
          />
          {!item.algorithms.length && (
            <Text style={ui.subtitle}>No built-in algorithms entered yet.</Text>
          )}
          <TextInput
            placeholderTextColor={color.muted}
            keyboardAppearance="dark"
            style={ui.input}
            placeholder="Add your own algorithm"
            value={custom}
            onChangeText={setCustom}
          />
          <Button
            title="Add algorithm"
            disabled={!custom.trim()}
            onPress={() => {
              update((s) => selectSolution(s, item, custom.trim(), true));
              setCustom("");
            }}
          />
          <SetupMoves moves={item.setup} />
          {!!item.sources?.length && (
            <View style={{ gap: 10, marginTop: 20 }}>
              <Text style={ui.label}>REFERENCES</Text>
              {item.sources.map((source) => (
                <Pressable
                  key={source.url}
                  accessibilityRole="link"
                  onPress={() => Linking.openURL(source.url)}
                >
                  <Text style={ui.badge}>{source.name} ↗</Text>
                </Pressable>
              ))}
            </View>
          )}
        </Sheet>
      )}
      {editor && (
        <ContentEditor
          store={store}
          update={update}
          json={json}
          setJson={setJson}
          error={error}
          setError={setError}
          onClose={() => setEditor(false)}
        />
      )}
      {settings && (
        <LearningSettings
          title={zbllScope?.name ?? type}
          ids={(zbllScope?.cases ?? casesForType).map((c) => c.id)}
          twoLook={zbll ? undefined : twoLookIds}
          learned={store.learned}
          onClose={() => setSettings(false)}
          onBulk={() => {
            setBulkChanges(new Map());
            setSettings(false);
          }}
          setGroupLearned={setGroupLearned}
        />
      )}
    </View>
  );
}
function LearningSettings({
  title,
  ids,
  twoLook,
  learned,
  setGroupLearned,
  onClose,
  onBulk,
}: {
  title: string;
  ids: string[];
  twoLook?: string[];
  learned: string[];
  setGroupLearned: (ids: string[], value: boolean) => void;
  onClose: () => void;
  onBulk: () => void;
}) {
  const [error, setError] = useState("");
  const allLearned = ids.every((id) => learned.includes(id));
  const twoLookLearned = twoLook?.every((id) => learned.includes(id));
  return (
    <Sheet title={`${title} learning settings`} onClose={onClose}>
      <Text style={[ui.subtitle, { marginBottom: 18 }]}>
        Choose a preset or fine-tune the cases you want to retain in your
        practice list.
      </Text>
      {twoLook && (
        <>
          <Button
            title={
              twoLookLearned ? "Mark 2-look unlearned" : "Mark 2-look learned"
            }
            onPress={() => {
              if (allLearned && twoLookLearned) {
                setError(
                  "Mark all cases unlearned first; a complete set cannot have 2-look removed on its own.",
                );
                return;
              }
              setGroupLearned(twoLook, !twoLookLearned);
              setError("");
            }}
          />
          <View style={{ height: 12 }} />
        </>
      )}
      <Button
        title={allLearned ? "Mark all unlearned" : "Mark all learned"}
        onPress={() => {
          setGroupLearned(ids, !allLearned);
          setError("");
        }}
      />
      {error ? (
        <Text style={[ui.error, { marginTop: 12 }]}>{error}</Text>
      ) : null}
      <View style={ui.divider} />
      <Button title="Select multiple learned" onPress={onBulk} />
    </Sheet>
  );
}
function ContentEditor({
  store,
  update,
  json,
  setJson,
  error,
  setError,
  onClose,
}: {
  store: Store;
  update: Props["update"];
  json: string;
  setJson: (s: string) => void;
  error: string;
  setError: (s: string) => void;
  onClose: () => void;
}) {
  const [id, setId] = useState(store.cases[0].id);
  const [draft, setDraft] = useState({ ...store.cases[0] });
  const [algorithms, setAlgorithms] = useState(draft.algorithms.join("\n")),
    [answers, setAnswers] = useState(draft.answers.join(", "));
  const [raw, setRaw] = useState(false);
  const apply = () => {
    try {
      const c = {
        ...draft,
        algorithms: algorithms
          .split("\n")
          .map((a) => a.trim())
          .filter(Boolean),
        answers: answers
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean),
      };
      c.algorithmSources = c.algorithmSources?.filter((s) =>
        c.algorithms.includes(s.moves),
      );
      const cases = validateContent(
        { version: 1, cases: store.cases.map((x) => (x.id === id ? c : x)) },
        store.cases,
      );
      update((s) => ({ ...s, cases }));
      setError(
        "Saved on this device. Export the JSON to bundle it with the app.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid content");
    }
  };
  return (
    <Sheet title="Content studio" onClose={onClose}>
      <Text style={[ui.subtitle, { marginBottom: 18 }]}>
        Author the 78 case records on desktop or phone. Setup moves must lead
        from solved to the target case, with yellow on top and green in front.
        Recognition choices use case IDs.
      </Text>
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        horizontal
        style={{ marginBottom: 20 }}
      >
        <View style={ui.row}>
          {store.cases.map((c) => (
            <Pressable
              key={c.id}
              style={[ui.chip, id === c.id && ui.selected]}
              onPress={() => {
                setId(c.id);
                setDraft({ ...c });
                setAlgorithms(c.algorithms.join("\n"));
                setAnswers(c.answers.join(", "));
                setError("");
              }}
            >
              <Text style={ui.badge}>{c.name}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <Text style={ui.label}>{id}</Text>
      <TextInput
        placeholderTextColor={color.muted}
        keyboardAppearance="dark"
        accessibilityLabel="Case name"
        style={ui.input}
        value={draft.name}
        onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
      />
      <TextInput
        placeholderTextColor={color.muted}
        keyboardAppearance="dark"
        accessibilityLabel="Family"
        style={ui.input}
        value={draft.family}
        onChangeText={(family) => setDraft((d) => ({ ...d, family }))}
      />
      <Button
        title={draft.twoLook ? "✓ In 2-look preset" : "Add to 2-look preset"}
        onPress={() => setDraft((d) => ({ ...d, twoLook: !d.twoLook }))}
      />
      <Text style={[ui.label, { marginTop: 20 }]}>SETUP SCRAMBLE</Text>
      <TextInput
        placeholderTextColor={color.muted}
        keyboardAppearance="dark"
        style={ui.input}
        value={draft.setup}
        onChangeText={(setup) => setDraft((d) => ({ ...d, setup }))}
        placeholder="Moves from solved to this case"
      />
      <Text style={ui.label}>ALGORITHMS · ONE PER LINE</Text>
      <TextInput
        placeholderTextColor={color.muted}
        keyboardAppearance="dark"
        multiline
        style={[ui.input, { minHeight: 100 }]}
        value={algorithms}
        onChangeText={setAlgorithms}
      />
      <Text style={ui.label}>RECOGNITION ANSWER IDS · COMMA SEPARATED</Text>
      <TextInput
        placeholderTextColor={color.muted}
        keyboardAppearance="dark"
        style={ui.input}
        value={answers}
        onChangeText={setAnswers}
        placeholder="pll-t, pll-jb, pll-y, pll-rb"
      />
      <Button title="Save case" onPress={apply} />
      {error ? (
        <Text style={[ui.subtitle, { marginVertical: 12 }]}>{error}</Text>
      ) : null}
      <View style={ui.divider} />
      <Button
        title={raw ? "Hide JSON import / export" : "JSON import / export"}
        onPress={() => {
          setJson(JSON.stringify({ version: 1, cases: store.cases }, null, 2));
          setRaw(!raw);
        }}
      />
      {raw && (
        <>
          <TextInput
            placeholderTextColor={color.muted}
            keyboardAppearance="dark"
            multiline
            accessibilityLabel="Content JSON"
            style={[
              ui.input,
              { minHeight: 260, fontSize: 11, fontFamily: "Digital" },
            ]}
            value={json}
            onChangeText={setJson}
          />
          <View style={ui.row}>
            <Button
              title="Import JSON"
              onPress={() => {
                try {
                  const cases = validateContent(JSON.parse(json), store.cases);
                  update((s) => ({ ...s, cases }));
                  setError("Content imported.");
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Invalid JSON");
                }
              }}
            />
            {Platform.OS === "web" && (
              <Button
                title="Download JSON"
                onPress={() => {
                  const blob = new Blob(
                    [
                      JSON.stringify(
                        { version: 1, cases: store.cases },
                        null,
                        2,
                      ),
                    ],
                    { type: "application/json" },
                  );
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "cubingio-content.json";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              />
            )}
          </View>
        </>
      )}
    </Sheet>
  );
}
