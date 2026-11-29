"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { notificationsService } from "@/services/notifications.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";

/** A page of your notifications — the bell's latest, or the full list. */
export function useNotifications(params, options = {}) {
  return useQuery({
    queryKey: queryKeys.notifications.list(params),
    queryFn: () => notificationsService.list(params),
    placeholderData: keepPreviousData,
    ...queryPresets.live,
    ...options,
  });
}
