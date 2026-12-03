"use client";
import FboBlock from "@/components/common/FboBlock";
import { legFbo } from "@/lib/fbo";
import TribecaLetterhead from "@/components/common/TribecaLetterhead";
import {
  DocumentHeading,
  DocumentSection,
  DocumentGrid,
  DocumentRoute,
  DocumentTable,
  DocumentAdvisor,
  DocumentFooter,
  DocumentPhotos,
} from "@/components/common/DocumentPreview";
import { uploadUrl } from "@/services/uploads.service";
import { formatCalendarDate } from "@/lib/date";
import { formatTime } from "@/lib/time";

/** Client document order matches renderItineraryPdf; operator-only weights and luggage never enter it. */
export default function ItineraryPreview({ item }) {
  if (!item) return null;
  const legs = item.raw?.legs || item.legs || [];
  return (
    <div className="flex flex-col gap-5 w-full min-w-0">
      <TribecaLetterhead document logoUrl={item.logoUrl} />
      <DocumentHeading
        title="ITINERARY · Passenger Briefing & Flight Itinerary"
        reference={item.tripReference}
        subtitle={`Prepared for ${item.client || "—"}`}
        status={item.status}
        date={`Departure ${item.departureDateLabel || "—"}`}
      />
      <DocumentRoute
        origin={item.originCode}
        destination={item.destinationCode}
        departure={`${item.departureDateLabel || "—"} · ${formatTime(item.departureTime)} local`}
        secondary={
          item.arrivalTime
            ? `Est. Arrival ${item.arrivalTimeLabel} local`
            : null
        }
      />
      <DocumentSection title="Aircraft & Flight Summary">
        <DocumentGrid
          items={[
            ["Aircraft", item.aircraft],
            ["Tail Number", item.aircraftTail],
            ["Operator", item.operator],
            ["Flight Duration", item.flightTime],
            ["Distance (Miles)", item.miles],
            ["Trip Status", item.tripStatus],
          ]}
        />
      </DocumentSection>
      <DocumentPhotos
        photos={[
          { label: "Aircraft Exterior", url: item.exteriorImageUrl },
          { label: "Aircraft Interior / Cabin", url: item.interiorImageUrl },
        ]}
      />
      <DocumentSection title="FBO Handling & Concierge Services">
        <DocumentGrid
          items={[
            ["In-Flight Catering", item.catering],
            ["Ground Transport", item.groundTransport],
          ]}
        />
      </DocumentSection>
      {legs.length > 1 && (
        <DocumentSection title="Flight Legs">
          <DocumentTable
            columns={[
              { label: "Leg", right: true, width: "14%" },
              { label: "Route", width: "36%" },
              { label: "Departure" },
            ]}
            rows={legs.map((leg) => [
              leg.sequence,
              `${leg.originAirport?.icao || "—"} → ${leg.destinationAirport?.icao || "—"}`,
              `${formatCalendarDate(leg.departureDate)} · ${formatTime(leg.departureTime)}`,
            ])}
          />
        </DocumentSection>
      )}
      {legs.map((leg) => (
        <DocumentSection
          key={leg?.id ?? leg?.sequence}
          title={`Leg ${leg?.sequence}: ${leg?.originAirport?.icao ?? "—"} → ${leg?.destinationAirport?.icao ?? "—"}`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FboBlock label="Departure FBO" fbo={legFbo(leg, "departure")} />
            <FboBlock label="Arrival FBO" fbo={legFbo(leg, "arrival")} />
          </div>
        </DocumentSection>
      ))}
      <DocumentSection
        title={`Passenger Manifest (${item.passengers?.length || 0})`}
      >
        {item.passengers?.length ? (
          <DocumentTable
            columns={[
              { label: "#", right: true, width: "10%" },
              { label: "Full Name", width: "32%" },
              { label: "Date of Birth", width: "28%" },
              { label: "Passport / ID", right: true },
            ]}
            rows={item.passengers.map((pax, index) => [
              String(index + 1).padStart(2, "0"),
              pax.fullName || "—",
              formatCalendarDate(pax.dateOfBirth),
              pax.passportNumber || "—",
            ])}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            No passengers recorded on manifest.
          </p>
        )}
      </DocumentSection>
      {(item.operatorItineraryText || item.operatorItineraryUrl) && (
        <DocumentSection title="Operator Dispatch Briefing">
          {item.operatorItineraryText && (
            <p className="text-sm whitespace-pre-wrap break-words">
              {item.operatorItineraryText}
            </p>
          )}
          {item.operatorItineraryUrl && (
            <a
              href={
                item.id
                  ? `/api/itineraries/${item.id}/operator-attachment`
                  : uploadUrl(item.operatorItineraryUrl)
              }
              target="_blank"
              rel="noreferrer"
              className="text-sm text-document-accent underline"
            >
              View Operator Attachment
            </a>
          )}
        </DocumentSection>
      )}
      {item.notes && (
        <DocumentSection title="Additional Notes">
          <p className="text-sm whitespace-pre-wrap break-words">
            {item.notes}
          </p>
        </DocumentSection>
      )}
      <DocumentAdvisor broker={item.assignedBroker} />
      <DocumentFooter />
      {!item.passengers?.length && item.passengerCount > 0 && (
        <p className="text-xs text-muted-foreground">
          {item.passengerCount}{" "}
          {item.passengerCount === 1 ? "passenger" : "passengers"} on the trip ·
          Manifest names pending confirmation
        </p>
      )}
    </div>
  );
}
