import { useMemo, useState } from "react";
import {
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  Share,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Penalty, Solve, Store } from "../domain/models";
import { zbllAttemptNames } from "../domain/zbllTraining";
import {
  moveSolve,
  selectSolves,
  solveTime,
  solveTitle,
} from "../domain/solveList";
import { best, formatTime } from "../domain/statistics";
import { CubePicker } from "./Tournament";
import { scrambleText } from "../domain/tournament";
import { PuzzlePreview } from "./Puzzle";
import { ScoreEntry } from "./EventGoals";
import { SessionPicker } from "./SessionPicker";
import { scoreDescription, scoredEvent } from "../domain/eventMilestones";
import { eventOf, events } from "../domain/events";
import { Button, Sheet } from "./common";
import { useDeleteSolve } from "./useDeleteSolve";
import { color, ui } from "./theme";
import { useResponsiveLayout } from "./responsive";

const dateText = (date: number) =>
  new Date(date).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
export function SessionScreen({
  onReview,
  store,
  update,
}: {
  onReview?: () => void;
  store: Store;
  update: (fn: (s: Store) => Store) => void;
}) {
  const layout = useResponsiveLayout();
  const solveColumns =
    layout.width >= 1000 ? 6 : layout.wide ? 5 : layout.width < 390 ? 2 : 3;
  const solveTileWidth =
    (layout.width - layout.padding * 2 - (solveColumns - 1) * 8) / solveColumns;
  const session =
    store.sessions.find((s) => s.id === store.activeSessionId) ??
    store.sessions[0];
  const event = eventOf(session);
  const caseNames = useMemo(
    () => (event === "zbll" ? zbllAttemptNames(store.attempts) : undefined),
    [store.attempts, event],
  );
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"date" | "time">("date");
  const [direction, setDirection] = useState<"ascending" | "descending">(
    "descending",
  );
  const [hasPenalty, setHasPenalty] = useState(false);
  const [hasComment, setHasComment] = useState(false);
  const [panel, setPanel] = useState<"filter" | "sessions" | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cube, setCube] = useState(0);
  const [moving, setMoving] = useState(false);
  const [notice, setNotice] = useState("");
  const owner = store.sessions.find((s) =>
    s.solves.some((x) => x.id === selectedId),
  );
  const solve = owner?.solves.find((s) => s.id === selectedId);
  const set =
    solve?.details?.event === "333mbf" ? solve.details.scrambles : null;
  const visible = useMemo(
    () =>
      selectSolves(session.solves, {
        query,
        sort,
        direction,
        hasPenalty,
        hasComment,
        caseNames,
      }),
    [session.solves, query, sort, direction, hasPenalty, hasComment, caseNames],
  );
  const patch = (changes: Partial<Solve>) =>
    update((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === owner?.id
          ? {
              ...x,
              solves: x.solves.map((v) =>
                v.id === selectedId ? { ...v, ...changes } : v,
              ),
            }
          : x,
      ),
      attempts: s.attempts.map((a) =>
        a.id === selectedId ? { ...a, ...changes } : a,
      ),
    }));
  const close = () => {
    Keyboard.dismiss();
    setSelectedId(null);
    setCube(0);
    setMoving(false);
    setNotice("");
  };
  const deletion = useDeleteSolve(update, close);
  const solveText = () =>
    solve && owner
      ? `${solveTitle(solve)}\n${events[eventOf(owner)]} · ${dateText(solve.createdAt)}\n${solve.score ? scoreDescription(eventOf(owner), solve) + "\n" : ""}Scramble${set ? "s" : ""}:\n${scrambleText(solve)}${solve.details?.event === "333fm" ? "\nSolution: " + solve.details.solution : ""}\nSession: ${owner.name}${solve.comment ? `\nComment: ${solve.comment}` : ""}`
      : "";
  const action = async (kind: "copy" | "share") => {
    Keyboard.dismiss();
    try {
      if (kind === "copy") {
        await Clipboard.setStringAsync(solveText());
        setNotice("Solve copied.");
      } else if (
        Platform.OS === "web" &&
        typeof navigator !== "undefined" &&
        navigator.share
      )
        await navigator.share({ text: solveText() });
      else if (Platform.OS === "web") {
        await Clipboard.setStringAsync(solveText());
        setNotice("Sharing is unavailable in this browser. Solve copied.");
      } else await Share.share({ message: solveText() });
    } catch {
      setNotice("Could not complete that action. Please try again.");
    }
  };
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        key={`solve-grid-${solveColumns}`}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        data={visible}
        numColumns={solveColumns}
        columnWrapperStyle={{ justifyContent: "space-between" }}
        keyExtractor={(s) => s.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[ui.page, layout.page]}
        ListHeaderComponent={
          <>
            <View
              style={[
                ui.between,
                { alignItems: "flex-start", marginBottom: 18 },
              ]}
            >
              <View style={{ flexGrow: 1, flexShrink: 1 }}>
                <Pressable
                  disabled={!!onReview}
                  onPress={() => setPanel("sessions")}
                  accessibilityRole="button"
                  accessibilityLabel="Choose session"
                  style={ui.row}
                >
                  <Text style={[ui.title, { flexShrink: 1 }]}>
                    {session.name}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color={color.accent}
                  />
                </Pressable>
                {session.name !== events[eventOf(session)] && (
                  <Text style={[ui.subtitle, { marginTop: 8 }]}>
                    {events[eventOf(session)]}
                  </Text>
                )}
                <Text style={ui.subtitle}>
                  Created{" "}
                  {session.createdAt
                    ? dateText(session.createdAt)
                    : "date unavailable"}
                </Text>
              </View>
              {!onReview && (
                <View
                  style={{
                    flexGrow: 1,
                    maxWidth: layout.wide ? 370 : undefined,
                    width: layout.wide ? undefined : "100%",
                  }}
                >
                  <TextInput
                    accessibilityLabel="Search solves"
                    placeholder={
                      caseNames
                        ? "Search cases, times, scrambles…"
                        : "Search times, scrambles, comments…"
                    }
                    placeholderTextColor={color.muted}
                    value={query}
                    onChangeText={setQuery}
                    style={[ui.input, { marginTop: 0 }]}
                  />
                  <View style={[ui.row, { justifyContent: "flex-end" }]}>
                    <Button
                      title={`Filter${hasPenalty || hasComment ? " •" : ""}`}
                      onPress={() => setPanel("filter")}
                    />
                    <Button
                      title={`Sort: ${sort === "date" ? "Date" : "Time"} ${direction === "descending" ? "↓" : "↑"}`}
                      onPress={() => setPanel("filter")}
                    />
                  </View>
                </View>
              )}
            </View>
            <Text style={[ui.subtitle, { marginBottom: 16 }]}>
              {onReview ? (
                "Practice only · This time won’t affect your stats."
              ) : (
                <>
                  {visible.length} of {session.solves.length} solves
                  {!scoredEvent(event) &&
                    " · Best " + formatTime(best(session.solves))}
                </>
              )}
            </Text>
          </>
        }
        ListEmptyComponent={
          <View style={ui.card}>
            <Text style={ui.text}>
              {session.solves.length
                ? "No solves match your search and filters."
                : "Your solves will appear here after you use the timer."}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View solve ${solveTitle(item)}`}
            onPress={() => {
              setSelectedId(item.id);
              setNotice("");
            }}
            style={[
              ui.card,
              {
                width: solveTileWidth,
                ...(onReview ? ui.selected : {}),
                minHeight: 38,
                paddingHorizontal: 6,
                paddingVertical: 2,
                marginBottom: 6,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
              },
            ]}
          >
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[ui.text, { fontFamily: "Digital", fontSize: 20 }]}
            >
              {solveTime(item)}
            </Text>
            {caseNames?.has(item.id) && (
              <Text style={[ui.badge, { marginBottom: 4 }]}>
                {caseNames.get(item.id)}
              </Text>
            )}
            {scoredEvent(event) && (
              <Text style={ui.subtitle}>{scoreDescription(event, item)}</Text>
            )}
          </Pressable>
        )}
      />
      {panel === "sessions" && (
        <SessionPicker
          store={store}
          update={update}
          close={() => setPanel(null)}
        />
      )}
      {panel === "filter" && (
        <Sheet title="Filter & sort" onClose={() => setPanel(null)}>
          <Text style={ui.label}>SORT BY</Text>
          <View style={ui.row}>
            {(["date", "time"] as const).map((v) => (
              <Choice
                key={v}
                label={v === "date" ? "Date" : "Solve time"}
                selected={sort === v}
                onPress={() => setSort(v)}
              />
            ))}
          </View>
          <Text style={[ui.label, { marginTop: 22 }]}>ORDER</Text>
          <View style={ui.row}>
            {(["ascending", "descending"] as const).map((v) => (
              <Choice
                key={v}
                label={v === "ascending" ? "Ascending" : "Descending"}
                selected={direction === v}
                onPress={() => setDirection(v)}
              />
            ))}
          </View>
          <View style={[ui.between, { marginTop: 22 }]}>
            <Text style={ui.text}>Has penalty (+2 or DNF)</Text>
            <Switch
              accessibilityLabel="Has penalty"
              value={hasPenalty}
              onValueChange={setHasPenalty}
            />
          </View>
          <View style={[ui.between, { marginVertical: 22 }]}>
            <Text style={ui.text}>Has comment</Text>
            <Switch
              accessibilityLabel="Has comment"
              value={hasComment}
              onValueChange={setHasComment}
            />
          </View>
          <Button title="Done" onPress={() => setPanel(null)} />
        </Sheet>
      )}
      {solve && owner && (
        <Sheet
          title={solveTitle(solve)}
          closeLabel="Done"
          onClose={() => {
            close();
            onReview?.();
          }}
        >
          {onReview && (
            <Text
              style={[ui.subtitle, { color: color.accent, marginBottom: 10 }]}
            >
              Try +2 or DNF, then tap Done. This time is temporary.
            </Text>
          )}
          <View>
            <Text style={ui.subtitle}>
              {events[eventOf(owner)]}
              {caseNames?.has(solve.id) ? " · " + caseNames.get(solve.id) : ""}
            </Text>
            <Text style={ui.subtitle}>{dateText(solve.createdAt)}</Text>
            {!onReview && (
              <ScoreEntry
                event={eventOf(owner)}
                solve={solve}
                onSave={(score, penalty) => {
                  patch({ score, penalty });
                  close();
                }}
              />
            )}
            {solve.phasesMs && (
              <Text style={[ui.text, { marginTop: 12 }]}>
                Splits · {solve.phasesMs.map(formatTime).join("  /  ")}
              </Text>
            )}
            <Text style={[ui.label, { marginTop: 24 }]}>SCRAMBLE</Text>
            {set && (
              <CubePicker count={set.length} index={cube} select={setCube} />
            )}
            <Text selectable style={[ui.text, { lineHeight: 25 }]}>
              {set?.[cube] ?? solve.scramble}
            </Text>
            <Text style={[ui.label, { marginTop: 24 }]}>SCRAMBLE PREVIEW</Text>
            <View style={[ui.card, { alignItems: "center" }]}>
              <PuzzlePreview
                event={eventOf(owner)}
                bright={store.preferences.bright}
                key={cube}
                notation={set?.[cube] ?? solve.scramble}
                size={Math.min(300, layout.width - layout.padding * 2 - 42)}
              />
            </View>
            {solve.details?.event !== "333fm" && (
              <View style={[ui.row, { marginBottom: 20 }]}>
                {(["none", "+2", "DNF"] as Penalty[]).map((p) => (
                  <Choice
                    key={p}
                    label={p === "none" ? "OK" : p}
                    selected={solve.penalty === p}
                    onPress={() => {
                      Keyboard.dismiss();
                      patch({ penalty: p });
                    }}
                  />
                ))}
              </View>
            )}
            {!onReview && (
              <>
                <View style={ui.row}>
                  <Button
                    title="Copy solve"
                    onPress={() => void action("copy")}
                  />
                  <Button
                    title="Share solve"
                    onPress={() => void action("share")}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete solve"
                    style={ui.chip}
                    onPress={() => deletion.request(solve)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={22}
                      color={color.red}
                    />
                  </Pressable>
                </View>
                {!!notice && (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[ui.subtitle, { marginTop: 10 }]}
                  >
                    {notice}
                  </Text>
                )}
                <View style={ui.divider} />
                <Text style={ui.label}>SESSION</Text>
                <View style={ui.between}>
                  <Text style={ui.text}>{owner.name}</Text>
                  <Button
                    title="Move solve"
                    onPress={() => {
                      Keyboard.dismiss();
                      setMoving(!moving);
                    }}
                  />
                </View>
                {moving && (
                  <View style={{ gap: 10, marginTop: 14 }}>
                    {store.sessions
                      .filter(
                        (s) =>
                          s.id !== owner.id && eventOf(s) === eventOf(owner),
                      )
                      .map((s) => (
                        <Button
                          key={s.id}
                          title={`Move to ${s.name}`}
                          onPress={() => {
                            update((state) => moveSolve(state, solve.id, s.id));
                            setMoving(false);
                            setNotice(`Moved to ${s.name}.`);
                          }}
                        />
                      ))}
                    {!store.sessions.some(
                      (s) => s.id !== owner.id && eventOf(s) === eventOf(owner),
                    ) && (
                      <Text style={ui.subtitle}>
                        Create another session for this event first.
                      </Text>
                    )}
                  </View>
                )}
                <View style={ui.divider} />
                <Text style={ui.label}>COMMENT</Text>
                <TextInput
                  accessibilityLabel="Solve comment"
                  multiline
                  placeholder="Add a comment…"
                  placeholderTextColor={color.muted}
                  value={solve.comment ?? ""}
                  onChangeText={(comment) => patch({ comment })}
                  style={[
                    ui.input,
                    { minHeight: 110, textAlignVertical: "top" },
                  ]}
                />
                <Text style={ui.subtitle}>Comments save automatically.</Text>
              </>
            )}
          </View>
        </Sheet>
      )}
      {deletion.panel}
    </View>
  );
}
function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[ui.chip, selected && ui.selected]}
      onPress={onPress}
    >
      <Text style={ui.text}>{label}</Text>
    </Pressable>
  );
}
