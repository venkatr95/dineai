import type { OpeningHours } from "@dineai/types";
import { placeStatus, reservationNote, reservationPolicyOf, type ReservationPolicy } from "@dineai/utils";

export function PlaceFacts({
  place,
  compact = false,
}: {
  place: { openingHours?: OpeningHours | null; features?: string[]; cuisines?: string[] };
  compact?: boolean;
}) {
  if (!place.openingHours) return null;
  const status = placeStatus(place.openingHours);
  const policy: ReservationPolicy = reservationPolicyOf(place);
  const note = reservationNote(policy);
  return (
    <div className={compact ? "mt-2 text-sm" : "mt-3 text-sm"}>
      <p>
        <span
          className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
            status.flag === "Open" ? "bg-peach text-plum" : "border border-line text-muted"
          }`}
        >
          {status.flag}
        </span>
        <span className="text-muted">{status.timings}</span>
      </p>
      {status.holidayName ? <p className="mt-1 text-muted">{status.holidayName}{status.note ? ` · ${status.note}` : ""}</p> : null}
      {!status.holidayName && status.note ? <p className="mt-1 text-muted">{status.note}</p> : null}
      <p className="mt-1 text-plum">{note}</p>
    </div>
  );
}
