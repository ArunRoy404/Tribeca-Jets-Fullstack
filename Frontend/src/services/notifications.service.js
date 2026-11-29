import { request, requestWithMeta } from "@/lib/axios";

/**
 * Thin wrappers around `/notifications` (Feedback B7) — always the signed-in
 * person's own. No toasts, no redirects, no cache writes.
 */
export const notificationsService = {
  /** GET /notifications — newest first; `unread: true` for only the unread. */
  list: (params) => requestWithMeta({ url: "/notifications", method: "GET", params }),

  /** GET /notifications/unread-count — `{ unread }`, the number on the bell. */
  unreadCount: () => request({ url: "/notifications/unread-count", method: "GET" }),

  /** POST /notifications/:id/read */
  markRead: (id) => request({ url: `/notifications/${id}/read`, method: "POST" }),

  /** POST /notifications/read-all — `{ updated }`. */
  markAllRead: () => request({ url: "/notifications/read-all", method: "POST" }),
};
