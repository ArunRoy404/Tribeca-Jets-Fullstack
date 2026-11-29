"use client";

import RecordPicker from "@/components/common/record-picker/RecordPicker";
import { useClientPassengers } from "@/hooks/clients";
import { formatCalendarDate, toDateInput } from "@/lib/date";

/** The list shows only the passport's last four; the full number fills the row on pick. */
const maskedPassport = (number) => (number ? `Passport •••• ${String(number).slice(-4)}` : null);

const option = (person) => ({
  value: person.id,
  label: person.fullName,
  description: [
    person.dateOfBirth ? formatCalendarDate(person.dateOfBirth) : null,
    maskedPassport(person.passportNumber),
    person.lastTripReference,
  ].filter(Boolean).join(" · "),
});

export default function SavedPassengerPicker({ clientId, onPick, disabled }) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <RecordPicker
        value="" useList={useClientPassengers} params={{ clientId }} getOption={option}
        placeholder="Add from past trips" searchPlaceholder="Search passenger names…" itemLabel="passengers"
        disabled={!clientId || disabled}
        onChange={(_, person) => person && onPick({
          fullName: person.fullName,
          dateOfBirth: toDateInput(person.dateOfBirth),
          weightLb: person.weightLb ?? "",
          passportNumber: person.passportNumber ?? "",
        })}
      />
      <p className="font-montserrat text-[11px] text-muted-foreground">
        Copies the name, date of birth, weight and passport from their last trip. Check the passport is still current.
      </p>
    </div>
  );
}
