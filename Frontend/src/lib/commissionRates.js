import { formatCalendarDate } from "@/lib/date";
import { formatTimestamp } from "@/lib/archive";
import { personName } from "@/lib/lead";

/**
 * Display helpers for broker commission rates and their history (B14a, Ari
 * A1 / A2). Every figure comes from the API; nothing here computes one.
 */

const DASH = "—";

export const LEAD_ORIGINS = ["BROKER", "TRIBECA"];
const ORIGIN_LABELS = { BROKER: "Broker-generated", TRIBECA: "Tribeca-generated" };
/** A booking's lead origin. Null on trips booked before B14a — "Not set", never guessed. */
export const formatLeadOrigin = (value) => (value ? (ORIGIN_LABELS[value] ?? value) : "Not set");

export const CHANGE_KINDS = ["RATE", "OVERRIDE", "LEAD_ORIGIN", "TRANSFER", "SPLIT"];
const KIND_LABELS = { TRANSFER: "Trip transfer", SPLIT: "Commission split", RATE: "Rate change", OVERRIDE: "Booking override", LEAD_ORIGIN: "Lead origin" };
export const formatChangeKind = (value) => (value ? (KIND_LABELS[value] ?? value) : DASH);

export const formatPercent = (value) => (value === null || value === undefined ? DASH : `${Number(value)}%`);

/** What each named key in a history row's before/after means on screen. */
const FIELD_LABELS = {
  recipient: "Recipient",
  sharePercent: "Share",
  status: "Status",
  overridden: "Overridden",
  ownLeadPercent: "Own-lead",
  tribecaLeadPercent: "Tribeca-lead",
  managementFeePercent: "Management fee",
  percentage: "Rate",
  amount: "Amount",
  finalAmount: "Final amount",
  basis: "Basis",
  leadOrigin: "Lead origin",
};
const PERCENT_FIELDS = new Set(["sharePercent", "ownLeadPercent", "tribecaLeadPercent", "managementFeePercent", "percentage"]);

function formatField(key, value) {
  if (value === null || value === undefined) return key === "leadOrigin" ? "Not set" : DASH;
  if (key === "leadOrigin") return formatLeadOrigin(value);
  if (PERCENT_FIELDS.has(key)) return formatPercent(value);
  return String(value);
}

/**
 * "Own-lead 30% → 35%", one line per figure that changed. A first rate (no
 * `before`) reads "Own-lead 35%".
 */
export function describeChange(before, after) {
  const keys = Object.keys(after ?? {}).filter((key) => key in FIELD_LABELS);
  const lines = keys
    .filter((key) => !before || before[key] !== after[key])
    .map((key) =>
      before
        ? `${FIELD_LABELS[key]} ${formatField(key, before[key])} → ${formatField(key, after[key])}`
        : `${FIELD_LABELS[key]} ${formatField(key, after[key])}`,
    );
  return lines.length ? lines : ["No figure changed"];
}

/** A history row for the table or a card. */
export function toHistoryRow(change) {
  return {
    id: change?.id,
    kind: formatChangeKind(change?.kind),
    broker: change?.broker ? personName(change.broker) : DASH,
    trip: change?.trip?.reference ? `TJ-${change.trip.reference}` : DASH,
    tripId: change?.trip?.id ?? null,
    commission: change?.commission?.reference ? `COM-${change.commission.reference}` : DASH,
    changes: describeChange(change?.before, change?.after),
    reason: change?.reason || DASH,
    effective: formatCalendarDate(change?.effectiveDate),
    by: change?.createdBy ? personName(change.createdBy) : DASH,
    when: formatTimestamp(change?.createdAt),
  };
}
