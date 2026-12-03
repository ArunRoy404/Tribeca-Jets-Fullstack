"use client";

import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCreateTripStore } from "@/store/useCreateTripStore";
import { useBookingConfirmationStore } from "@/store/useBookingConfirmationStore";
import { useCreateTrip, useUpdateTrip } from "@/hooks/trips";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { documentsService } from "@/services/documents.service";
import { optionalNumber, optionalText } from "@/lib/form";
import { toastError } from "@/lib/toast";

/**
 * Builds the payload from the draft and saves it. Blank optional fields are
 * omitted on create and cleared on edit (`lib/form.js`), and a round trip's
 * return leg is the outbound reversed — the form never asked for its airports.
 */
export default function CreateFormActionBar() {
  const router = useRouter();
  const draft = useCreateTripStore();
  const openBookingModal = useBookingConfirmationStore((s) => s.openModal);
  const { mutate: createTrip, isPending: creating } = useCreateTrip();
  const { mutate: updateTrip, isPending: updating } = useUpdateTrip();
  const { canAccess } = usePermissions();
  // The API's rule: Trips · Reassign trips, held per person.
  const mayAssign = canAccess(Module.TRIPS, Action.ASSIGN);
  const editing = Boolean(draft.editingId);
  const busy = creating || updating;
  const opts = { editing };

  const buildPayload = (status) => {
    const legs = draft.legs.map((leg) => ({
      ...(leg.id ? { id: leg.id } : {}),
      originAirportId: leg.originAirportId,
      destinationAirportId: leg.destinationAirportId,
      departureDate: optionalText(leg.departureDate, opts),
      departureTime: optionalText(leg.departureTime, opts),
    }));
    const passengers = draft.passengers
      .filter((p) => p.fullName.trim())
      .map((p) => ({
        ...(p.id ? { id: p.id } : {}),
        fullName: p.fullName.trim(),
        weightLb: optionalNumber(p.weightLb, opts),
        dateOfBirth: optionalText(p.dateOfBirth, opts),
        passportNumber: optionalText(p.passportNumber, opts),
      }));

    return {
      clientId: draft.clientId,
      tripRequestId: optionalText(draft.tripRequestId, opts),
      luggageCount: optionalNumber(draft.luggageCount, opts),
      luggageWeightLb: optionalNumber(draft.luggageWeightLb, opts),
      ...(mayAssign ? { assignedBrokerId: optionalText(draft.assignedBrokerId, opts) } : {}),
      type: draft.type,
      ...(editing ? {} : { status }),
      operatorId: optionalText(draft.operatorId, opts),
      aircraftId: optionalText(draft.aircraftId, opts),
      aircraftDescription: draft.aircraftId ? optionalText("", opts) : optionalText(draft.aircraftDescription, opts),
      operatorConfirmed: Boolean(draft.operatorConfirmed),
      passengerCount: optionalNumber(draft.passengerCount, opts),
      legs,
      passengers,
      basePrice: optionalNumber(draft.basePrice, opts),
      operatorCost: optionalNumber(draft.operatorCost, opts),
      fetEnabled: draft.fetEnabled,
      fetIncluded: draft.fetIncluded,
      internalNotes: optionalText(draft.internalNotes, opts),
      clientNotes: optionalText(draft.clientNotes, opts),
    };
  };

  const save = (status) => {
    if (!draft.clientId) {
      toastError("Choose a client", "Select the client this trip is for before saving.");
      return;
    }

    const legs = draft.legs ?? [];
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      if (!leg.originAirportId || !leg.destinationAirportId) {
        toastError("Incomplete route", `Select origin and destination airports for Leg ${i + 1}.`);
        return;
      }
      if (leg.originAirportId === leg.destinationAirportId) {
        toastError("Invalid route", `Leg ${i + 1} departs and arrives at the same airport.`);
        return;
      }
      if (i > 0 && leg.departureDate && legs[i - 1].departureDate) {
        if (leg.departureDate < legs[i - 1].departureDate) {
          toastError("Invalid schedule", `Leg ${i + 1} departs before the leg ahead of it.`);
          return;
        }
      }
    }

    if (status === "CONFIRMED") {
      if (!draft.operatorId) {
        toastError("Operator required", "An operator must be assigned before confirming a trip.");
        return;
      }
      if (!legs[0]?.departureDate) {
        toastError("Departure date required", "Departure date must be set before confirming a trip.");
        return;
      }
      const count = Number(draft.passengerCount) || draft.passengers?.filter((p) => p.fullName?.trim())?.length || 0;
      if (count < 1) {
        toastError("Passengers required", "Passenger count or named passenger manifest must be provided.");
        return;
      }
    }

    const payload = buildPayload(status);
    const done = async (trip) => {
      if (!editing && trip?.id && draft.attachments?.length > 0) {
        for (const item of draft.attachments) {
          const url = typeof item === "string" ? item : item?.url;
          const title = typeof item === "object" && item?.title ? item.title : "Trip Document";
          if (url) {
            await documentsService
              .create({
                title,
                category: "OTHER",
                fileUrl: url,
                tripId: trip.id,
              })
              .catch(() => null);
          }
        }
      }
      if (!editing && (status === "BOOKED" || status === "CONFIRMED")) {
        openBookingModal(trip);
      }
      draft.reset?.();
      router.push(`/dashboard/trips/${trip?.id}`);
    };
    if (editing) updateTrip({ id: draft.editingId, ...payload }, { onSuccess: done });
    else createTrip(payload, { onSuccess: done });
  };

  const cancel = () => {
    const back = editing ? `/dashboard/trips/${draft.editingId}` : "/dashboard/trips";
    draft.reset?.();
    router.push(back);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-white p-4">
      <Button type="button" variant="outline" className="px-4" onClick={cancel} disabled={busy}>
        Cancel
      </Button>
      {!editing && (
        <Button type="button" variant="outline" className="gap-2 px-4" onClick={() => save("DRAFT")} disabled={busy}>
          <Pencil className="size-3.5" />
          Save as Draft
        </Button>
      )}
      <Button type="button" className="gap-2 px-4 ml-auto" onClick={() => save(draft.status)} disabled={busy}>
        {busy && <Loader2 className="size-3.5 animate-spin" />}
        {editing ? "Save Changes" : "Create Trip"}
      </Button>
    </div>
  );
}
