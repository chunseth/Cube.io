import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Session, Store, uid } from "../domain/models";
import {
  activateSession,
  deleteSession,
  PRACTICE_SESSIONS,
  renameSession,
  SESSION_NAME_LIMIT,
  sessionNameSuggestion,
} from "../domain/sessions";
import { EventId, eventOf, events } from "../domain/events";
import { EventIcon, EventPicker } from "./Puzzle";
import { Button, Sheet, SheetForm } from "./common";
import { ui, color } from "./theme";

const protectedIds = new Set(["main", ...PRACTICE_SESSIONS.map((s) => s.id)]);
export function SessionPicker({
  store,
  update,
  close,
  create = false,
  guided = false,
}: {
  store: Store;
  update: (fn: (s: Store) => Store) => void;
  close: () => void;
  create?: boolean;
  guided?: boolean;
}) {
  const [step, setStep] = useState<"list" | "edit" | "delete">(
    create ? "edit" : "list",
  );
  const [target, setTarget] = useState<Session>();
  const [name, setName] = useState("");
  const [event, setEvent] = useState<EventId>("333");
  const [suggested, setSuggested] = useState(false);
  const changeName = (value: string) => {
    setName(value);
    setSuggested(false);
  };
  const saveLabel = target ? "Save name" : "Create session";
  const sessionName = name.trim() || (target ? "" : events[event]);
  const list = !create && (
    <>
      <Button
        title="New session"
        onPress={() => {
          changeName("");
          setTarget(undefined);
          setEvent("333");
          setStep("edit");
        }}
      />
      {store.sessions.map((s) => {
        const selected = s.id === store.activeSessionId;
        return (
          <View
            key={s.id}
            style={[
              ui.row,
              {
                flexWrap: "nowrap",
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderBottomColor: color.line,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[ui.row, { flex: 1, flexWrap: "nowrap", minHeight: 52 }]}
              onPress={() => {
                update((v) => activateSession(v, s.id));
                close();
              }}
            >
              <EventIcon
                event={eventOf(s)}
                size={25}
                tint={selected ? color.accent : color.muted}
              />
              <View style={{ flex: 1 }}>
                <Text style={[ui.text, { fontSize: 16 }]} numberOfLines={2}>
                  {s.name}
                </Text>
                <Text style={ui.subtitle}>
                  {events[eventOf(s)]} · {s.solves.length} solves
                </Text>
              </View>
              {selected && (
                <Ionicons name="checkmark" size={20} color={color.accent} />
              )}
            </Pressable>
            {!protectedIds.has(s.id) && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Rename " + s.name}
                  style={{ padding: 12 }}
                  onPress={() => {
                    changeName(s.name);
                    setTarget(s);
                    setStep("edit");
                  }}
                >
                  <Ionicons name="pencil" size={20} color={color.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Delete " + s.name}
                  style={{ padding: 12 }}
                  onPress={() => {
                    setTarget(s);
                    setStep("delete");
                  }}
                >
                  <Ionicons name="trash-outline" size={20} color={color.red} />
                </Pressable>
              </>
            )}
          </View>
        );
      })}
    </>
  );
  const title =
    step === "delete"
      ? "Delete session?"
      : target
        ? "Rename session"
        : "New session";
  const form =
    step === "list" ? null : step === "delete" && target ? (
      <>
        <Text style={[ui.text, { marginBottom: 20 }]}>
          Delete {target.name} and all {target.solves.length} solves? This
          cannot be undone.
        </Text>
        <Button
          title="Delete session"
          onPress={() => {
            update((s) => deleteSession(s, target.id));
            setTarget(undefined);
            setStep("list");
          }}
        />
      </>
    ) : (
      <SheetForm>
        {(input) => (
          <>
            {guided && (
              <Text
                style={[ui.subtitle, { color: color.accent, marginBottom: 12 }]}
              >
                Pick another event, then tap Create session. Nothing here will
                be saved.
              </Text>
            )}
            {!target && (
              <EventPicker event={event} select={setEvent} guided={guided} />
            )}
            <Text style={ui.text}>Session name</Text>
            <TextInput
              {...input}
              accessibilityLabel="Session name"
              autoFocus={!!target}
              placeholder={
                target
                  ? "Enter a session name"
                  : guided && event === "333"
                    ? "Choose an event above"
                    : events[event]
              }
              placeholderTextColor={color.muted}
              keyboardAppearance="dark"
              style={ui.input}
              value={name}
              onChangeText={changeName}
              selectTextOnFocus={suggested}
              maxLength={SESSION_NAME_LIMIT}
            />
            {suggested && (
              <Text
                accessibilityRole="alert"
                style={[ui.subtitle, { marginBottom: 12 }]}
              >
                That name is taken. Edit the suggestion or tap “{saveLabel}” to
                use it.
              </Text>
            )}
            <Button
              title={saveLabel}
              disabled={!sessionName || (guided && event === "333")}
              onPress={() => {
                const suggestion = sessionNameSuggestion(
                  store.sessions,
                  sessionName,
                  target?.id,
                );
                if (suggestion) {
                  setName(suggestion);
                  setSuggested(true);
                  return;
                }
                const id = uid(),
                  createdAt = Date.now();
                update((s) =>
                  target
                    ? renameSession(s, target.id, sessionName)
                    : {
                        ...s,
                        activeSessionId: id,
                        sessions: [
                          {
                            id,
                            name: sessionName,
                            event,
                            solves: [],
                            createdAt,
                          },
                          ...s.sessions,
                        ],
                      },
                );
                close();
              }}
            />
          </>
        )}
      </SheetForm>
    );
  if (create)
    return (
      <Sheet title={title} onClose={close}>
        {form}
      </Sheet>
    );

  return (
    <Sheet
      title="Sessions"
      onClose={close}
      detail={
        form
          ? { title, children: form, onClose: () => setStep("list") }
          : undefined
      }
    >
      {list}
    </Sheet>
  );
}
