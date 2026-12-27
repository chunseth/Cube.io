import { Text, View } from "react-native";
import { AverageRecord } from "../domain/progress";
import { formatAverage, resultMs } from "../domain/statistics";
import { scrambleText } from "../domain/tournament";
import { solveTitle } from "../domain/solveList";
import { PuzzlePreview } from "./Puzzle";
import { EventId } from "../domain/events";
import { Sheet } from "./common";
import { color, ui } from "./theme";

export function ProgressDetails({
  record,
  window,
  caseLabel,
  caseTitle,
  event,
  bright,
  onClose,
}: {
  record: AverageRecord;
  window: number;
  caseLabel?: "Best Case" | "Worst Case";
  caseTitle?: string;
  event: EventId;
  bright?: boolean;
  onClose: () => void;
}) {
  const title =
    window === 1
      ? (caseLabel ?? "Best Single")
      : window === 3
        ? "Best Mo3"
        : `Best Ao${window}`;
  const maxTime = Math.max(
    1,
    ...record.entries
      .map(({ solve }) => resultMs(solve))
      .filter(Number.isFinite),
  );
  const trim = window === 3 ? 0 : Math.ceil(window * 0.05);
  return (
    <Sheet title={title} onClose={onClose} closeLabel="Done">
      {caseTitle && (
        <Text
          style={[
            ui.text,
            { fontSize: 18, fontWeight: "600", marginBottom: 4 },
          ]}
        >
          {caseTitle}
        </Text>
      )}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          fontFamily: "Digital",
          fontSize: 42,
          color: color.ink,
          marginBottom: 16,
        }}
      >
        {window === 1
          ? solveTitle(record.entries[0].solve)
          : formatAverage(record.value)}
      </Text>
      {window === 1 ? (
        <>
          <Text style={ui.label}>SCRAMBLE</Text>
          <Text
            selectable
            style={[ui.text, { lineHeight: 24, marginBottom: 16 }]}
          >
            {scrambleText(record.entries[0].solve)}
          </Text>
          <View style={{ alignItems: "center" }}>
            <PuzzlePreview
              notation={record.entries[0].solve.scramble}
              event={event}
              bright={bright}
              size={250}
            />
          </View>
        </>
      ) : (
        <>
          <Text style={[ui.subtitle, { marginBottom: 20 }]}>
            {window} consecutive solves, oldest first.
            {trim
              ? trim === 1
                ? " The fastest and slowest solves are excluded."
                : ` The fastest ${trim} and slowest ${trim} solves are excluded.`
              : " All three times count."}
          </Text>
          {record.entries.map(({ solve, solveNumber, excluded }) => (
            <View
              key={solve.id}
              style={{
                paddingVertical: 16,
                borderTopWidth: 1,
                borderTopColor: color.line,
              }}
            >
              <View style={ui.between}>
                <Text style={ui.subtitle}>Solve {solveNumber}</Text>
                <View style={ui.row}>
                  {excluded && <Text style={ui.badge}>Excluded</Text>}
                  <Text
                    style={{
                      fontFamily: "Digital",
                      fontSize: 26,
                      color: excluded ? color.muted : color.ink,
                    }}
                  >
                    {solveTitle(solve)}
                  </Text>
                </View>
              </View>
              <View
                style={{
                  height: 4,
                  backgroundColor: color.blue,
                  borderRadius: 2,
                  marginVertical: 12,
                }}
              >
                <View
                  style={{
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: excluded ? color.muted : color.accent,
                    width: `${Number.isFinite(resultMs(solve)) ? (resultMs(solve) / maxTime) * 100 : 100}%`,
                    opacity: excluded ? 0.45 : 1,
                  }}
                />
              </View>
              <Text selectable style={[ui.text, { lineHeight: 23 }]}>
                {scrambleText(solve)}
              </Text>
            </View>
          ))}
        </>
      )}
    </Sheet>
  );
}
