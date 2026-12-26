import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Session, Store, uid } from "../domain/models";
import { activateSession, PRACTICE_SESSIONS } from "../domain/sessions";
import { EventId, eventOf, events } from "../domain/events";
import { EventIcon, EventPicker } from "./Puzzle";
import { Button, Sheet } from "./common";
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
  const back = () => (step === "list" || create ? close() : setStep("list"));
  return (
    <Sheet
      key={step}
      title={
        step === "list"
          ? "Sessions"
          : step === "delete"
            ? "Delete session?"
            : target
              ? "Rename session"
              : "New session"
      }
      onClose={back}
    >
      {step === "list" ? (
        <>
          <Button
            title="New session"
            onPress={() => {
              setName("");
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
                  style={[
                    ui.row,
                    { flex: 1, flexWrap: "nowrap", minHeight: 52 },
                  ]}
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
                        setName(s.name);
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
                      <Ionicons
                        name="trash-outline"
                        size={20}
                        color={color.red}
                      />
                    </Pressable>
                  </>
                )}
              </View>
            );
          })}
        </>
      ) : step === "delete" && target ? (
        <>
          <Text style={[ui.text, { marginBottom: 20 }]}>
            Delete {target.name} and all {target.solves.length} solves? This
            cannot be undone.
          </Text>
          <Button
            title="Delete session"
            onPress={() => {
              update((s) => {
                const sessions = s.sessions.filter((x) => x.id !== target.id);
                return { ...s, sessions, activeSessionId: sessions[0].id };
              });
              close();
            }}
          />
        </>
      ) : (
        <>
          {guided && (
            <Text
              style={[ui.subtitle, { color: color.accent, marginBottom: 12 }]}
            >
              Pick another event, then tap Create session. Nothing here will be
              saved.
            </Text>
          )}
          {!target && (
            <EventPicker event={event} select={setEvent} guided={guided} />
          )}
          <Text style={ui.text}>Session name</Text>
          <TextInput
            accessibilityLabel="Session name"
            placeholder={
              guided && event === "333"
                ? "Choose an event above"
                : events[event]
            }
            placeholderTextColor={color.muted}
            keyboardAppearance="dark"
            style={ui.input}
            value={name}
            onChangeText={setName}
            maxLength={50}
          />
          <Button
            title={target ? "Save name" : "Create session"}
            disabled={guided ? event === "333" : !!target && !name.trim()}
            onPress={() => {
              const id = uid(),
                createdAt = Date.now();
              update((s) =>
                target
                  ? {
                      ...s,
                      sessions: s.sessions.map((x) =>
                        x.id === target.id ? { ...x, name: name.trim() } : x,
                      ),
                    }
                  : {
                      ...s,
                      activeSessionId: id,
                      sessions: [
                        {
                          id,
                          name: name.trim() || events[event],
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
    </Sheet>
  );
}
