import { timeAgo } from "@/lib/date";
import { formatTimestamp } from "@/lib/archive";

/** How each kind reads in the bell. The wire value is the backend's enum. */
const KINDS = {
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
    typeof row?.link === "string" && row.link.startsWith("/dashboard/")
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
