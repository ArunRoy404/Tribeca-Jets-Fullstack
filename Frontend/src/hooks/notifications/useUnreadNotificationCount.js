"use client";

import { useQuery } from "@tanstack/react-query";
import { notificationsService } from "@/services/notifications.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";

/** The number on the bell, kept close to live (the `live` preset polls). */
export function useUnreadNotificationCount(options = {}) {
  return useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: () => notificationsService.unreadCount(),
    ...queryPresets.live,
    ...options,
  });
}
