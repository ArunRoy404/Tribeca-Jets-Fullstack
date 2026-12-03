"use client";

import { useAirportDetails } from "@/hooks/airports";
import AirportPicker from "@/components/airports/AirportPicker";
import FboPicker from "@/components/airports/FboPicker";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import { useMemo, useState } from "react";
import { FileText, X } from "lucide-react";
import { useItinerariesStore } from "@/store/useItinerariesStore";
import { useCreateItinerary, useUpdateItinerary } from "@/hooks/itineraries";
import { useTrip } from "@/hooks/trips";
import { formatTripStatus } from "@/lib/trip";
import { displayName } from "@/lib/client";
import { formatCalendarDate } from "@/lib/date";
import { formatTime } from "@/lib/time";
import { optionalText } from "@/lib/form";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import { CommonTimePicker } from "@/components/common/TimePicker";
import TripPicker from "@/components/trips/TripPicker";
import DetailTabNav from "@/components/common/DetailTabNav";
import FileUpload, { ACCEPT } from "@/components/common/FileUpload";
import ItineraryPreview from "@/components/itineraries/ItineraryPreview";
import { cn } from "@/lib/utils";

function FieldWrapper({ label, children }) {
  return (
    <div className="flex flex-col gap-1.5 w-full min-w-0">
      {label && (
        <label className="font-montserrat text-[13px] font-medium text-foreground">
          {label}
        </label>
      )}
      {children}
    </div>
  );
}

function TimeField({ label, value, onChange, disabled }) {
  return (
    <FieldWrapper label={label}>
      <CommonTimePicker
        value={value}
        disabled={disabled}
        onChange={onChange}
        placeholder="Choose arrival time"
        className="h-11"
      />
    </FieldWrapper>
  );
}

const TABS = [
  { id: "form", label: "Form" },
  { id: "preview", label: "Preview" },
];

/** "N780EX · Gulfstream G550", the free-text description, or a dash. */
function aircraftLabel(tripLike) {
  if (tripLike?.aircraft)
    return (
      [tripLike.aircraft.tailNumber, tripLike.aircraft.model]
        .filter(Boolean)
        .join(" · ") || "—"
    );
  return tripLike?.aircraftDescription || "—";
}

/** Preview-only document fields shared by create and edit; no second stored identity. */
function previewDocumentFields(source, form, status) {
  return {
    legs: source?.legs ?? [],
    arrivalTime: form.arrivalTime || null,
    assignedBroker: source?.assignedBroker ?? null,
    operatorItineraryUrl: form.operatorItineraryUrl || null,
    operatorItineraryText: form.operatorItineraryText || "",
    notes: form.notes || "",
    status,
  };
}

/** The live preview while building against a freshly-picked trip (its full
 * detail, legs and passengers included — the list picker's rows do not carry
 * them). Nothing here is stored; it is only what the saved document would
 * show, built from the same fields the API itself would compute. */
function previewFromTripDetail(trip, form) {
  const legs = trip?.legs ?? [];
  const first = legs[0] ?? null;
  const last = legs.length ? legs[legs.length - 1] : null;
  return {
    ...previewDocumentFields(trip, form, "Pending"),
    tripReference:
      trip?.reference !== undefined && trip?.reference !== null
        ? `TJ-${trip.reference}`
        : "New Itinerary",
    client: trip?.client ? displayName(trip.client) : "—",
    originCode: first?.originAirport?.icao ?? "—",
    destinationCode: last?.destinationAirport?.icao ?? "—",
    departureDateLabel: first?.departureDate
      ? formatCalendarDate(first.departureDate)
      : "—",
    departureTime: form.departureTime || first?.departureTime || "—",
    arrivalTimeLabel: form.arrivalTime ? formatTime(form.arrivalTime) : "—",
    aircraft: aircraftLabel(trip),
    aircraftTail: trip?.aircraft?.tailNumber ?? "—",
    operator: trip?.operator?.name ?? "—",
    flightTime: form.flightTime || "—",
    miles: form.miles || "—",
    passengers: trip?.passengers ?? [],
    passengerCount: trip?.passengerCount ?? trip?.passengers?.length ?? 0,
    catering: form.catering || "—",
    groundTransport: form.groundTransport || "—",
    // as the saved document will.
    tripStatus: formatTripStatus(trip?.status),
    logoUrl: form.logoUrl || null,
    exteriorImageUrl:
      form.exteriorImage ||
      trip?.quote?.exteriorImageUrl ||
      trip?.aircraft?.exteriorImageUrl ||
      null,
    interiorImageUrl:
      form.interiorImage ||
      trip?.quote?.interiorImageUrl ||
      trip?.aircraft?.interiorImageUrl ||
      null,
  };
}

/** The live preview while editing an existing document — `editingItinerary`
 * already carries every trip-derived field flattened onto it (the API's own
 * response shape), so it needs no second trip fetch. */
function previewFromItinerary(itinerary, form) {
  return {
    ...previewDocumentFields(
      itinerary,
      form,
      itinerary?.status?.replaceAll("_", " ") || "Pending",
    ),
    tripReference: itinerary?.tripReference ?? "—",
    client: itinerary?.client ? displayName(itinerary.client) : "—",
    originCode: itinerary?.originAirport?.icao ?? "—",
    destinationCode: itinerary?.destinationAirport?.icao ?? "—",
    departureDateLabel: itinerary?.departureDate
      ? formatCalendarDate(itinerary.departureDate)
      : "—",
    departureTime: form.departureTime || itinerary?.departureTime || "—",
    arrivalTimeLabel: form.arrivalTime ? formatTime(form.arrivalTime) : "—",
    aircraft: aircraftLabel(itinerary),
    aircraftTail: itinerary?.aircraft?.tailNumber ?? "—",
    operator: itinerary?.operator?.name ?? "—",
    flightTime: form.flightTime || "—",
    miles: form.miles || "—",
    passengers: itinerary?.passengers ?? [],
    passengerCount:
      itinerary?.passengerCount ?? itinerary?.passengers?.length ?? 0,
    catering: form.catering || "—",
    groundTransport: form.groundTransport || "—",
    tripStatus: formatTripStatus(itinerary?.tripStatus),
    logoUrl: form.logoUrl || null,
    // Removing an override restores the booked quote's photo, then the aircraft's.
    exteriorImageUrl:
      form.exteriorImage ||
      itinerary?.quotePhotos?.exteriorImageUrl ||
      itinerary?.aircraft?.exteriorImageUrl ||
      null,
    interiorImageUrl:
      form.interiorImage ||
      itinerary?.quotePhotos?.interiorImageUrl ||
      itinerary?.aircraft?.interiorImageUrl ||
      null,
  };
}

/** Add or edit a trip's passenger document. Mounted only while `open`, and
 * keyed by the record being edited (`ItineraryForm` below), so a fresh open
 * always starts from the right initial state without an effect racing the
 * first render. */
export default function BuildItineraryDialog() {
  const open = useItinerariesStore((s) => s.buildModalOpen);
  const editingItinerary = useItinerariesStore((s) => s.editingItinerary);
  const closeModal = useItinerariesStore((s) => s.closeBuildModal);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeModal()}>
      <DialogContent
        showCloseButton={false}
        className="w-[97vw] h-[94vh] max-w-none sm:max-w-none p-0 gap-0 flex flex-col overflow-hidden rounded-xl"
      >
        {open && (
          <ItineraryForm
            key={editingItinerary?.id ?? "new"}
            itinerary={editingItinerary}
            onDone={closeModal}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function initialForm(itinerary) {
  return {
    linkedTripId: itinerary?.tripId ?? "",
    logoUrl: itinerary?.logoUrl || "",
    departureTime: itinerary?.departureTime || "",
    arrivalTime: itinerary?.arrivalTime || "",
    flightTime: itinerary?.flightTime || "",
    miles: itinerary?.miles || "",
    operatorItineraryUrl: itinerary?.operatorItineraryUrl || "",
    operatorItineraryText: itinerary?.operatorItineraryText || "",
    exteriorImage: itinerary?.exteriorImageOverride || "",
    interiorImage: itinerary?.interiorImageOverride || "",
    catering: itinerary?.catering || "",
    groundTransport: itinerary?.groundTransport || "",
    notes: itinerary?.notes || "",
  };
}

function ItineraryForm({ itinerary, onDone }) {
  const isEditing = Boolean(itinerary);
  const { canAccess } = usePermissions();
  const mayEditTrip = canAccess(Module.TRIPS, Action.EDIT);
  const [legEdits, setLegEdits] = useState({});
  const [activeTab, setActiveTab] = useState("form");
  const [form, setForm] = useState(() => initialForm(itinerary));
  const set = (field) => (value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  // Trip detail (legs, passengers) is fetched once a trip is chosen for live preview.
  const { data: selectedTrip } = useTrip(form.linkedTripId, {
    enabled: Boolean(form.linkedTripId),
  });

  const liveLegs =
    selectedTrip?.legs ?? itinerary?.legs ?? itinerary?.raw?.legs ?? [];
  const draftLegs = liveLegs.map((leg) => ({ ...leg, ...legEdits?.[leg.id] }));
  const changedLegs = draftLegs.filter(leg => {
    const stored = liveLegs.find(row => row?.id === leg?.id);
    return ['originAirportId', 'destinationAirportId', 'departureFboId', 'arrivalFboId'].some(key => (leg?.[key] ?? null) !== (stored?.[key] ?? null));
  });
  const previewItem = useMemo(
    () =>
      isEditing
        ? previewFromItinerary(itinerary, form)
        : previewFromTripDetail(selectedTrip, form),
    [isEditing, itinerary, selectedTrip, form],
  );

  const airportDetails = useAirportDetails(Object.values(legEdits).flatMap(leg => [leg?.originAirportId, leg?.destinationAirportId]));
  const fullAirports = new Map(airportDetails.filter(query => query?.data).map(query => [query.data.id, query.data]));
  const previewLegs = draftLegs.map(leg => ({ ...leg, originAirport: fullAirports.get(leg?.originAirportId) ?? leg?.originAirport, destinationAirport: fullAirports.get(leg?.destinationAirportId) ?? leg?.destinationAirport }));
  const preview = { ...previewItem, legs: previewLegs };
  const { mutate: createItinerary, isPending: creating } = useCreateItinerary();
  const { mutate: updateItinerary, isPending: updating } = useUpdateItinerary();
  const saving = creating || updating;

  const handleSubmit = (e) => {
    e.preventDefault();

    const fields = {
      logoUrl: optionalText(form.logoUrl, { editing: isEditing }),
      ...(mayEditTrip &&
      form.departureTime !== (isEditing ? (itinerary?.departureTime ?? "") : "")
        ? {
            departureTime: optionalText(form.departureTime, {
              editing: isEditing,
            }),
          }
        : {}),
      ...(mayEditTrip && changedLegs.length
        ? {
            legs: changedLegs
              .map((leg) => ({
                id: leg.id,
                originAirportId: leg.originAirportId,
                destinationAirportId: leg.destinationAirportId,
                departureFboId: leg.departureFboId ?? null,
                arrivalFboId: leg.arrivalFboId ?? null,
              })),
          }
        : {}),
      arrivalTime: optionalText(form.arrivalTime, { editing: isEditing }),
      flightTime: optionalText(form.flightTime, { editing: isEditing }),
      miles: optionalText(form.miles, { editing: isEditing }),
      operatorItineraryUrl: optionalText(form.operatorItineraryUrl, {
        editing: isEditing,
      }),
      operatorItineraryText: optionalText(form.operatorItineraryText, {
        editing: isEditing,
      }),
      exteriorImageUrl: optionalText(form.exteriorImage, {
        editing: isEditing,
      }),
      interiorImageUrl: optionalText(form.interiorImage, {
        editing: isEditing,
      }),
      catering: optionalText(form.catering, { editing: isEditing }),
      groundTransport: optionalText(form.groundTransport, {
        editing: isEditing,
      }),
      notes: optionalText(form.notes, { editing: isEditing }),
    };

    if (isEditing) {
      updateItinerary({ id: itinerary.id, ...fields }, { onSuccess: onDone });
    } else {
      if (!form.linkedTripId) return;
      createItinerary(
        { tripId: form.linkedTripId, ...fields },
        { onSuccess: onDone },
      );
    }
  };

  return (
    <>
      {/* Responsive switcher — only large screens show both panes at once */}
      <div className="lg:hidden border-b border-border px-4 pt-2">
        <DetailTabNav
          tabs={TABS}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: the form */}
        <form
          onSubmit={handleSubmit}
          className={cn(
            "flex-1 min-w-0 overflow-y-auto p-6 flex flex-col gap-5",
            activeTab !== "form" && "hidden lg:flex",
          )}
        >
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-border">
            <div className="flex flex-col gap-1">
              <h2 className="font-montserrat font-bold text-[20px] text-foreground">
                {isEditing ? "Edit Itinerary" : "Build Itinerary"}
              </h2>
              <p className="font-montserrat text-[13px] text-muted-foreground">
                {isEditing
                  ? `For ${itinerary?.tripReference ?? "this trip"}`
                  : "Compose the passenger itinerary from a saved trip"}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onDone}
              aria-label="Close"
            >
              <X className="size-4" />
            </Button>
          </div>

          {isEditing ? (
            <div className="flex flex-col gap-1 p-3 rounded-md bg-secondary/40 border border-border/50">
              <p className="font-montserrat font-bold text-[13px] text-foreground">
                {itinerary?.tripReference}
              </p>
              <p className="font-montserrat text-[12px] text-muted-foreground">
                {itinerary?.client ? displayName(itinerary.client) : "—"} •{" "}
                {itinerary?.originAirport?.icao ?? "—"} →{" "}
                {itinerary?.destinationAirport?.icao ?? "—"}
              </p>
            </div>
          ) : (
            <FieldWrapper label="Choose Saved Trip *">
              <TripPicker
                value={form.linkedTripId}
                onChange={(value) => {
                  set("linkedTripId")(value);
                  setLegEdits({});
                }}
                placeholder="Search and select a trip"
              />
              <p className="font-montserrat text-[11px] text-muted-foreground">
                Aircraft, operator, tail and the passenger manifest come from
                the trip. Airports and FBOs can be edited below by someone with
                Trips · Edit.
              </p>
              {selectedTrip && (
                <div className="flex flex-wrap items-center justify-between gap-2 mt-2 p-2.5 rounded-md bg-secondary/50 border border-border/60 text-[12px]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">
                      Passenger Count:{" "}
                      {selectedTrip?.passengerCount ??
                        selectedTrip?.passengers?.length ??
                        0}
                    </span>
                    <span className="text-muted-foreground">
                      (
                      {selectedTrip?.passengers?.length > 0
                        ? `${selectedTrip.passengers.length} named on manifest`
                        : "Manifest not yet named"}
                      )
                    </span>
                  </div>
                  <span className="text-purple font-medium text-[11px]">
                    Auto-populated from trip
                  </span>
                </div>
              )}
            </FieldWrapper>
          )}

          <FieldWrapper label="Optional Logo Upload">
            <FileUpload
              variant="dropzone"
              kind="image"
              visibility="PUBLIC"
              accept={ACCEPT.image}
              heading="Drag & drop a logo"
              description="or click to upload"
              value={form.logoUrl}
              onUploaded={(data) => set("logoUrl")(data.url)}
              onRemove={() => set("logoUrl")("")}
            />
          </FieldWrapper>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            <TimeField
              disabled={!mayEditTrip}
              label="Outbound Departure Time"
              value={form.departureTime}
              onChange={set("departureTime")}
            />
            <TimeField
              label="Outbound Arrival Time"
              value={form.arrivalTime}
              onChange={set("arrivalTime")}
            />
            <FieldWrapper label="Flight Time">
              <CommonInput
                placeholder="2h 45m"
                value={form.flightTime}
                onChange={(e) => set("flightTime")(e.target.value)}
                className="h-11 text-[13px] font-montserrat"
              />
            </FieldWrapper>
            <FieldWrapper label="Miles">
              <CommonInput
                placeholder="1,096 nm"
                value={form.miles}
                onChange={(e) => set("miles")(e.target.value)}
                className="h-11 text-[13px] font-montserrat"
              />
            </FieldWrapper>
          </div>

          <section className="flex flex-col gap-3">
            <h3 className="font-semibold">Legs</h3>
            <p className="text-xs text-muted-foreground">
              Add or remove legs on the trip form.
            </p>
            {!mayEditTrip && (
              <p className="text-xs text-muted-foreground">
                Airports and FBOs are changed by someone who can edit the trip.
              </p>
            )}
            {draftLegs.map((leg) => (
              <div
                key={leg?.id}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-border rounded-md p-3"
              >
                <p className="sm:col-span-2 text-sm font-medium">
                  Leg {leg?.sequence} · {formatCalendarDate(leg?.departureDate)}
                </p>
                <FieldWrapper label="Origin">
                  <AirportPicker
                    value={leg?.originAirportId}
                    disabled={!mayEditTrip}
                    onChange={(id, airport) =>
                      setLegEdits((prev) => ({
                        ...prev,
                        [leg.id]: {
                          ...prev?.[leg.id],
                          originAirportId: id,
                          originAirport: airport,
                          departureFboId: null,
                          departureFbo: null,
                        },
                      }))
                    }
                  />
                </FieldWrapper>
                <FieldWrapper label="Destination">
                  <AirportPicker
                    value={leg?.destinationAirportId}
                    disabled={!mayEditTrip}
                    onChange={(id, airport) =>
                      setLegEdits((prev) => ({
                        ...prev,
                        [leg.id]: {
                          ...prev?.[leg.id],
                          destinationAirportId: id,
                          destinationAirport: airport,
                          arrivalFboId: null,
                          arrivalFbo: null,
                        },
                      }))
                    }
                  />
                </FieldWrapper>
                <FieldWrapper label="Departure FBO">
                  <FboPicker
                    airportId={leg?.originAirportId}
                    value={leg?.departureFboId}
                    disabled={!mayEditTrip}
                    onChange={(id, fbo) =>
                      setLegEdits((prev) => ({
                        ...prev,
                        [leg.id]: {
                          ...prev?.[leg.id],
                          departureFboId: id || null,
                          departureFbo: fbo ?? null,
                        },
                      }))
                    }
                  />
                </FieldWrapper>
                <FieldWrapper label="Arrival FBO">
                  <FboPicker
                    airportId={leg?.destinationAirportId}
                    value={leg?.arrivalFboId}
                    disabled={!mayEditTrip}
                    onChange={(id, fbo) =>
                      setLegEdits((prev) => ({
                        ...prev,
                        [leg.id]: {
                          ...prev?.[leg.id],
                          arrivalFboId: id || null,
                          arrivalFbo: fbo ?? null,
                        },
                      }))
                    }
                  />
                </FieldWrapper>
              </div>
            ))}
          </section>

          {/* Operator Itinerary Import — the upload is real (the file is
              stored); nothing extracts data from it. No parsing pipeline
              exists anywhere in this system, and inventing one client-side
              would mean guessing at flight data from a PDF. */}
          <FieldWrapper label="Operator Itinerary Import">
            <p className="font-montserrat text-[13px] text-muted-foreground -mt-1">
              Attach the operator&apos;s itinerary (PDF, screenshot/photo, or
              text file) for reference on this record.
            </p>
            <FileUpload
              variant="dropzone"
              kind="auto"
              visibility="PRIVATE"
              accept={`${ACCEPT.image},${ACCEPT.document}`}
              heading="Drag & drop operator itinerary"
              description="PDF, screenshot/photo, or text file"
              value={form.operatorItineraryUrl}
              onUploaded={(data) => set("operatorItineraryUrl")(data.url)}
              onRemove={() => set("operatorItineraryUrl")("")}
            />
          </FieldWrapper>

          <FieldWrapper label="Operator Itinerary Text">
            <CommonInput
              type="textarea"
              placeholder="Paste operator itinerary text here if the file does not import cleanly..."
              value={form.operatorItineraryText}
              onChange={(e) => set("operatorItineraryText")(e.target.value)}
              rows={3}
              className="text-[13px] font-montserrat"
            />
          </FieldWrapper>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
            <FieldWrapper label="Aircraft Exterior Photo (overrides the quote or fleet photo)">
              <FileUpload
                variant="dropzone"
                kind="image"
                visibility="PUBLIC"
                accept={ACCEPT.image}
                heading="Drag & drop exterior photo"
                description="or click to upload"
                value={form.exteriorImage}
                library
                suggested={[
                  {
                    url:
                      selectedTrip?.quote?.exteriorImageUrl ||
                      itinerary?.quotePhotos?.exteriorImageUrl,
                    label: "Booked quote photo",
                  },
                  {
                    url:
                      selectedTrip?.aircraft?.exteriorImageUrl ||
                      itinerary?.aircraft?.exteriorImageUrl,
                    label: "Aircraft photo",
                  },
                ].filter((photo) => photo.url)}
                onUploaded={(data) => set("exteriorImage")(data.url)}
                onRemove={() => set("exteriorImage")("")}
              />
            </FieldWrapper>
            <FieldWrapper label="Cabin / Interior Photo (overrides the quote or fleet photo)">
              <FileUpload
                variant="dropzone"
                kind="image"
                visibility="PUBLIC"
                accept={ACCEPT.image}
                heading="Drag & drop cabin/interior photo"
                description="or click to upload"
                value={form.interiorImage}
                library
                suggested={[
                  {
                    url:
                      selectedTrip?.quote?.interiorImageUrl ||
                      itinerary?.quotePhotos?.interiorImageUrl,
                    label: "Booked quote photo",
                  },
                  {
                    url:
                      selectedTrip?.aircraft?.interiorImageUrl ||
                      itinerary?.aircraft?.interiorImageUrl,
                    label: "Aircraft photo",
                  },
                ].filter((photo) => photo.url)}
                onUploaded={(data) => set("interiorImage")(data.url)}
                onRemove={() => set("interiorImage")("")}
              />
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
            <FieldWrapper label="Catering">
              <CommonInput
                value={form.catering}
                onChange={(e) => set("catering")(e.target.value)}
                className="h-11 text-[13px] font-montserrat"
              />
            </FieldWrapper>
            <FieldWrapper label="Ground transport">
              <CommonInput
                value={form.groundTransport}
                onChange={(e) => set("groundTransport")(e.target.value)}
                className="h-11 text-[13px] font-montserrat"
              />
            </FieldWrapper>
          </div>

          <FieldWrapper label="Notes">
            <CommonInput
              type="textarea"
              placeholder="Internal notes visible to brokers only..."
              value={form.notes}
              onChange={(e) => set("notes")(e.target.value)}
              rows={3}
              className="text-[13px] font-montserrat"
            />
          </FieldWrapper>

          <div className="flex items-center gap-3 pt-4 border-t border-border w-full mt-auto">
            <Button
              type="button"
              variant="outline"
              className="h-10 px-5 gap-2"
              onClick={onDone}
            >
              <X className="size-4" />
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-10 px-5 gap-2"
              disabled={saving || (!isEditing && !form.linkedTripId)}
            >
              <FileText className="size-4" />
              {isEditing ? "Save Changes" : "Build Itinerary"}
            </Button>
          </div>
        </form>

        {/* Right: the live preview — same component the saved-record sheet
            renders, so what a broker composes here is exactly what gets saved. */}
        <div
          className={cn(
            "flex-1 min-w-0 overflow-y-auto p-6 border-t lg:border-t-0 lg:border-l border-border bg-secondary/20 flex flex-col gap-6",
            activeTab !== "preview" && "hidden lg:flex",
          )}
        >
          <ItineraryPreview item={preview} />
        </div>
      </div>
    </>
  );
}
