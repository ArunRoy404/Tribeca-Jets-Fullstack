import { timeAgo } from "@/lib/date";
import { formatTimestamp } from "@/lib/archive";

/** How each kind reads in the bell. The wire value is the backend's enum. */
const KINDS = {
  REIMBURSEMENT_SUBMITTED: { label: "Expense submitted", tone: "info" },
  REIMBURSEMENT_DECIDED: { label: "Expense decision", tone: "info" },
  REIMBURSEMENT_PAID: { label: "Expense reimbursed", tone: "success" },
  FOLLOW_UP_DUE: { label: "Follow-up due", tone: "info" },
  INVOICE_DUE: { label: "Invoice due", tone: "info" },
  INVOICE_OVERDUE: { label: "Invoice overdue", tone: "destructive" },
  OPERATOR_BILL_DUE: { label: "Operator bill due", tone: "info" },
  OPERATOR_BILL_OVERDUE: { label: "Operator bill overdue", tone: "destructive" },
  QUOTE_EXPIRING: { label: "Quote expiring", tone: "info" },
  FLIGHT_STATUS: { label: "Flight status", tone: "info" },

  TRIP_TRANSFER_REQUESTED: { label: "Transfer requested", tone: "info" },
  TRIP_TRANSFER_DECIDED: { label: "Transfer decision", tone: "info" },
  TRIP_APPROVAL_REQUESTED: { label: "Approval requested", tone: "info" },
  TRIP_APPROVAL_DECIDED: { label: "Approval decision", tone: "info" },
  TRIP_ASSIGNED: { label: "Trip assigned", tone: "info" },
  TRIP_BOOKED: { label: "Trip booked", tone: "info" },
  EMAIL_FAILED: { label: "Email not delivered", tone: "destructive" },
};

/**
 * One notification for the screen. `link` is an app path from the API and is
 * followed only when it is one (`/dashboard/…`), never an outside address.
 */
export function toNotification(row) {
  const kind = KINDS[row?.kind] ?? { label: "Notice", tone: "info" };
  const link =
    typeof row?.link === "string" && (row.link.startsWith("/dashboard/") || row.link.startsWith("/portal/"))
      ? row.link
      : null;
  return {
    id: row?.id,
    kind: row?.kind,
    kindLabel: kind.label,
    tone: kind.tone,
    title: row?.title ?? "",
    body: row?.body ?? null,
    link,
    unread: !row?.readAt,
    when: row?.createdAt ? timeAgo(row.createdAt) : "—",
    at: formatTimestamp(row?.createdAt),
  };
}
