import { Text, View } from "react-native";
import { placeStatus, reservationNote, reservationPolicyOf } from "@dineai/utils";
import { useTheme } from "./theme";

type Hours = Parameters<typeof placeStatus>[0];

export function PlaceFacts({
  place,
}: {
  place: { openingHours?: Hours | null; features?: string[]; cuisines?: string[] };
}) {
  const { styles } = useTheme();
  if (!place.openingHours) return null;
  const status = placeStatus(place.openingHours);
  const note = reservationNote(reservationPolicyOf(place));
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.menuText}>
        {status.flag} · {status.timings}
      </Text>
      {status.holidayName ? <Text style={styles.note}>{status.holidayName}{status.note ? ` · ${status.note}` : ""}</Text> : null}
      {!status.holidayName && status.note ? <Text style={styles.note}>{status.note}</Text> : null}
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}
