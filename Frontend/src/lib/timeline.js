import { formatClientStatus, formatLeadStage } from "@/lib/client";
import { auditFieldList } from "@/lib/auditLabels";
import { formatMoneyExact } from "@/lib/money";
import { getFullName } from "@/lib/user";
import { Module } from "@/lib/access";
import { formatDocumentCategory } from "@/lib/document";
import { formatTimestamp } from "@/lib/archive";

/**
 * Turning a timeline row into something a person reads.
 *
 * The API returns two shapes under one list: a `NOTE` somebody wrote, and an
 * `EVENT` the system recorded. This is the one place that decides how either
 * is worded, so the client timeline and — when Trips ships — the trip timeline
 * cannot describe the same event two different ways.
 */

/**
 * Which module governs each kind of subject under per-person permissions.
 */
export const SUBJECT_MODULE = {
  CLIENT: Module.CLIENTS,
  TRIP: Module.TRIPS,
  REFERRAL: Module.REFERRALS,
  FLIGHT: Module.FLIGHT_TRACKING,
};

/**
 * What each recorded action says, in the past tense, with the actor's name in
 * front of it.
 *
 * Only actions that actually reach a timeline are listed. An action with no
 * entry here is *humanised*, never guessed at: "client.follow_up_scheduled"
 * reads as "client follow up scheduled", which is clumsy and true. Inventing a
 * friendlier sentence for an action nobody has mapped would eventually put
 * words on the record that describe the wrong thing.
 */
const EVENT_PHRASES = {
  "client.created": "added this client",
  "client.updated": "updated this client",
  "client.deleted": "archived this client",
  "client.removed_bulk": "archived this client",
  "client.restored": "restored this client",
  "client.restored_bulk": "restored this client",
  "trip.created": "booked this trip",
  "trip.booked_from_quote": "booked this trip from its quote",
  "trip.updated": "updated this trip",
  "trip.credit_applied": "applied credit to this trip",
  "trip.credit_changed": "changed credit on this trip",
  "trip.credit_withdrawn": "withdrew credit from this trip",
  "trip.credit_restored": "restored credit on this trip",
  "trip.status_changed": "moved this trip",
  "trip.archived": "archived this trip",
  "trip.bulk_archived": "archived this trip",
  "trip.restored": "restored this trip",
  "trip.bulk_restored": "restored this trip",
  "trip.approved": "approved this trip",
  "trip.rejected": "declined this trip",
  "trip.resubmitted": "sent this trip back for approval",
  "referral.submitted": "submitted this referral",
  "referral.updated": "updated this referral",
  "referral.status_changed": "moved this referral",
  "referral.converted": "converted this referral into a client and a trip request",
  "referral.archived": "archived this referral",
  "referral.bulk_archived": "archived this referral",
  "referral.restored": "restored this referral",
  "referral.bulk_restored": "restored this referral",
  "flight.status_changed": "reported this flight",
  "flight.updated": "updated this flight",
  "email.sent": "emailed",
  "email.failed": "tried to email",
  "document.added": "filed a document",
  "document.updated": "updated a document",
  "document.replaced": "replaced the file of a document",
  "document.archived": "archived a document",
  "document.restored": "restored a document",
  "client_credit.created": "added credit to this account",
  "client_credit.updated": "updated credit on this account",
  "client_credit.removed": "withdrew credit from this account",
  "client_credit.restored": "restored credit to this account",
  "client.auto_advanced_on_booking": "auto-advanced client to active on trip booking",
};

const FLIGHT_STATUS_WORDS = {
  NOT_DEPARTED: "Not Departed",
  DELAYED: "Delayed",
  IN_FLIGHT: "In Flight",
  LANDED: "Landed",
  DIVERTED: "Diverted",
};

/** A flight report's tail: its estimate and its note, from what the entry stored. */
function flightDetail(metadata) {
  const eta = metadata?.estimatedArrival ? ` · ETA ${metadata.estimatedArrival}` : "";
  const note = metadata?.note ? ` — “${metadata.note}”` : "";
  return `${eta}${note}`;
}

const TRIP_STATUS_WORDS = {
  DRAFT: "Draft",
  BOOKED: "Booked",
  CONFIRMED: "Confirmed",
  IN_FLIGHT: "In Flight",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const REFERRAL_STATUS_WORDS = {
  SUBMITTED: "Submitted",
  CONTACTED: "Contacted",
  QUOTING: "Quoting",
  BOOKED: "Booked",
  COMPLETED: "Completed",
  LOST: "Lost",
  CANCELLED: "Cancelled",
};

/** `client.follow_up_scheduled` → `client follow up scheduled`. */
function humanise(action) {
  return String(action ?? "")
    .replace(/[._]/g, " ")
    .trim();
}

/**
 * The sentence for one recorded event.
 *
 * `client.updated` says which fields moved when the audit entry recorded them,
 * because "Barry updated this client" four times in a row tells nobody
 * anything. The list comes from the stored metadata — it is never derived from
 * the row, which would be a guess about a change that happened in the past.
 */
export function describeEvent(entry) {
  const phrase = EVENT_PHRASES[entry?.action] ?? humanise(entry?.action);
  if (entry?.action === "client.stage_changed") {
    const { from, to, via, tripReference } = entry.metadata ?? {};
    const context = via === "booking" ? `on booking${tripReference ? ` TJ-${tripReference}` : ""}` : "when a quote was marked sent";
    return `moved this client from ${formatClientStatus(from?.status)} / ${formatLeadStage(from?.leadStage)} to ${formatClientStatus(to?.status)} / ${formatLeadStage(to?.leadStage)} ${context}`;
  }

  const changedFields = entry?.metadata?.fields ?? Object.keys(entry?.metadata?.changes ?? {});
  if (entry?.action?.endsWith(".updated") && Array.isArray(changedFields) && changedFields.length) {
    const detail = entry.action === "flight.updated" ? flightDetail(entry.metadata) : "";
    return `updated ${auditFieldList(changedFields)}${detail}`;
  }

  if (entry?.action?.startsWith("client_credit.") && entry?.metadata?.amount) {
    const formattedAmount = "$" + Number(entry.metadata.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const typeLabel = entry.metadata.type === "APPLICATION" ? "applied" : "credit";
    return `${phrase} (${typeLabel} ${formattedAmount})`;
  }

  if (entry?.action === "client.payment_recorded" || entry?.action === "client.payment_withdrawn") {
    const verb = entry.action === "client.payment_recorded" ? "recorded" : "withdrawn";
    const method = entry?.metadata?.method === "WIRE_TRANSFER" ? "wire" : humanise(entry?.metadata?.method).toLowerCase();
    return `Payment of ${formatMoneyExact(entry?.metadata?.amount)} ${verb} on ${entry?.metadata?.number ?? "—"}${method ? ` (${method})` : ""}`;
  }

  if (entry?.action?.startsWith("trip.credit_") && entry?.metadata?.amount != null) {
    return `${phrase} — ${formatMoneyExact(entry.metadata.amount)} (${entry.metadata.beforeFet ? "before FET" : "after FET"})`;
  }
  const status = entry?.metadata?.changes?.status;
  if (status?.to) {
    return `${phrase} — status ${status.from ?? "unset"} → ${status.to}`;
  }

  // A trip's lifecycle move records `from`/`to` (and an optional note) rather
  // than a `changes` block — read straight from what the audit entry stored.
  if (entry?.action === "trip.status_changed" && entry?.metadata?.to) {
    const from = TRIP_STATUS_WORDS[entry.metadata.from] ?? entry.metadata.from;
    const to = TRIP_STATUS_WORDS[entry.metadata.to] ?? entry.metadata.to;
    const note = entry.metadata.note ? ` — “${entry.metadata.note}”` : "";
    return `${phrase} from ${from} to ${to}${note}`;
  }
  // A referral's status move records `from`/`to` the same way (#11).
  if (entry?.action === "referral.status_changed" && entry?.metadata?.to) {
    const from = REFERRAL_STATUS_WORDS[entry.metadata.from] ?? entry.metadata.from;
    const to = REFERRAL_STATUS_WORDS[entry.metadata.to] ?? entry.metadata.to;
    return `${phrase} from ${from} to ${to}`;
  }
  // A flight report (#14) records `from`/`to`, the estimate and the note the
  // desk gave with it. Nothing is live — the words say who reported it.
  if (entry?.action === "flight.status_changed" && entry?.metadata?.to) {
    const to = FLIGHT_STATUS_WORDS[entry.metadata.to] ?? entry.metadata.to;
    return `${phrase} ${to}${flightDetail(entry.metadata)}`;
  }
  // An email (#21) records who it went to, the subject, and whether a mail
  // server took it. LOGGED is said out loud: it was recorded and reached
  // nobody, and the timeline must not read as though the client has it.
  if ((entry?.action === "email.sent" || entry?.action === "email.failed") && entry?.metadata?.to) {
    const who = entry.metadata.toName ? `${entry.metadata.toName} (${entry.metadata.to})` : entry.metadata.to;
    const subject = entry.metadata.subject ? ` — “${entry.metadata.subject}”` : "";
    const outcome =
      entry.action === "email.failed"
        ? " · the mail server refused it"
        : entry.metadata.status === "LOGGED"
          ? " · not delivered: no mail server configured"
          : "";
    return `${phrase} ${who}${subject}${outcome}`;
  }
  // A vault document (#22) records its category, and its title unless it is
  // a passport or an ID — those stay off the timeline by name.
  if (entry?.action?.startsWith("document.") && entry?.metadata?.category) {
    const category = formatDocumentCategory(entry.metadata.category).toLowerCase();
    const title = entry.metadata.title ? ` “${entry.metadata.title}”` : "";
    return `${phrase} — ${category}${title}`;
  }
  if (entry?.action === "trip.booked_from_quote" && entry?.metadata?.quoteReference) {
    return `booked this trip from Q-${entry.metadata.quoteReference}`;
  }

  return phrase;
}

/** Who did it, or "The system" when the actor was removed or it was automatic. */
export function actorName(actor) {
  const name = getFullName(actor);
  return name || "The system";
}

/**
 * A timestamp the way a timeline shows one: relative while it is recent,
 * absolute once it is not.
 *
 * "3 days ago" stops being useful somewhere around a week, and a charter desk
 * reading a client's history six months on wants the date. Anything
 * unparseable renders as an em dash rather than "Invalid Date".
 */
export function timelineTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** The exact moment, for the `title` attribute — the relative label is lossy. */
export function timelineExactTime(value) {
  const label = formatTimestamp(value);
  return label === "—" ? undefined : label;
}

/**
 * Whether a note was edited after it was written.
 *
 * The API stamps `updatedAt` on create as well, so they are equal on an
 * untouched note; a second of tolerance keeps a write that straddled a tick
 * from claiming an edit nobody made.
 */
export function wasEdited(note) {
  if (!note?.createdAt || !note?.updatedAt) return false;
  return new Date(note.updatedAt) - new Date(note.createdAt) > 1000;
}
