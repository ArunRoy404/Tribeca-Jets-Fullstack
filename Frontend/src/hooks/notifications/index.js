/**
 * Public surface of the notifications data layer (Feedback B7).
 *
 * Components import from `@/hooks/notifications`, never the individual files.
 */
export { useNotifications } from "./useNotifications";
export { useUnreadNotificationCount } from "./useUnreadNotificationCount";
export { useMarkNotificationRead } from "./useMarkNotificationRead";
export { useMarkAllNotificationsRead } from "./useMarkAllNotificationsRead";
export { useNotificationsParams } from "./useNotificationsParams";
