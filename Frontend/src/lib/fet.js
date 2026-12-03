import { uploadUrl } from "@/services/uploads.service";
import { displayName } from "@/lib/client";
import { formatCalendarDate } from "@/lib/date";
import { formatMoneyExact } from "@/lib/money";
import { formatTripReference } from "@/lib/trip";
import { getFullName } from "@/lib/user";

/**
 * Display helpers for FET Accounting (B12a).
 *
 * Every figure on an entry — net FET, the stage, the effective payment and due
 * dates — is computed by the API, net of corrections. Nothing here works one
 * out again. Client and broker arrive only for a caller holding Clients ·
 * View; the Accountant never receives them, and nothing here guesses them.
 */

const DASH = "—";

/** The API's computed stages, in the order an entry moves through them. */
export const FET_STAGES = ["UPCOMING", "DUE_SOON", "READY", "SENT", "EXEMPT"];
const STAGE_LABELS = {
  UPCOMING: "Upcoming",
  DUE_SOON: "Due Soon",
  READY: "Ready to Send",
  SENT: "Sent to Accountant",
  EXEMPT: "Exempt",
};
export const formatFetStage = (stage) =>
  stage ? (STAGE_LABELS[stage] ?? stage) : DASH;

/** Sortable columns, the API's allowlist exactly. */
export const FET_SORTS = ["createdAt", "paidAt", "dueDate", "fetAmount"];
const SORT_LABELS = {
  createdAt: "Newest first",
  paidAt: "Payment date",
  dueDate: "Due date",
  fetAmount: "FET amount",
};
export const formatFetSort = (sort) => SORT_LABELS[sort] ?? sort;

const money = (value) =>
  value === null || value === undefined ? DASH : formatMoneyExact(value);

function route(legs) {
  if (!legs?.length) return DASH;
  const first = legs[0]?.originAirport?.icao ?? DASH;
  const last = legs[legs.length - 1]?.destinationAirport?.icao ?? DASH;
  return `${first} → ${last}`;
}

export function toFetRow(entry) {
  return {
    id: entry?.id,
    raw: entry,
    invoiceNumber: entry?.invoiceNumber ?? DASH,
    invoiceId: entry?.invoiceId ?? null,
    tripId: entry?.tripId ?? null,
    tripReference: entry?.trip
      ? formatTripReference(entry.trip.reference)
      : "No trip",
    route: route(entry?.trip?.legs),
    tripDate: formatCalendarDate(entry?.trip?.departureDate),
    client: entry?.client ? displayName(entry.client) : null,
    broker: entry?.trip?.assignedBroker
      ? getFullName(entry.trip.assignedBroker)
      : null,
    paidAt: formatCalendarDate(entry?.paidAt),
    dueDate: formatCalendarDate(entry?.dueDate),
    payment: money(entry?.paymentAmount),
    netFet: money(entry?.netFet),
    stage: formatFetStage(entry?.stage),
    reported: Boolean(entry?.reported),
    paidToIrs: Boolean(entry?.paidToIrs),
    exempt: Boolean(entry?.exempt),
    /** Only a live entry nobody has paid yet can go into an IRS payment. */
    payable: !entry?.deletedAt && !entry?.irsPaymentId && !entry?.exempt,
  };
}

/** "2026-11" → "Nov 2026"; "2026-Q4" stays as the API sends it. */
export function formatFetPeriod(period) {
  const match = /^(\d{4})-(\d{2})$/.exec(period ?? "");
  if (!match) return period ?? DASH;
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, 1),
  ).toLocaleString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const fetReportFileUrl = (id, format) =>
  uploadUrl(`/api/fet/reports/${id}/file?format=${format}`);
/** Last complete calendar period, seeded only once into the generation form. */
export function previousFetPeriod(kind, now = new Date()) {
  const month = now.getFullYear() * 12 + now.getMonth();
  const previousMonth = month - 1;
  const previousQuarterMonth = Math.floor(month / 3) * 3 - 3;
  return {
    kind: kind === "QUARTER" ? "QUARTER" : "MONTH",
    month: `${Math.floor(previousMonth / 12)}-${String((previousMonth % 12) + 1).padStart(2, "0")}`,
    quarter: `${Math.floor(previousQuarterMonth / 12)}-Q${Math.floor((previousQuarterMonth % 12) / 3) + 1}`,
  };
}
