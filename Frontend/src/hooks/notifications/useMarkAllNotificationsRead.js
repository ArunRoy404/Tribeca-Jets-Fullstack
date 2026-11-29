"use client";

import { useMutation } from "@tanstack/react-query";
import { notificationsService } from "@/services/notifications.service";
import { invalidate } from "@/lib/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { toastApiError, toastSuccess } from "@/lib/toast";

/** Marks every unread notice read. */
export function useMarkAllNotificationsRead() {
  return useMutation({
    mutationFn: () => notificationsService.markAllRead(),
    onSuccess: (data) => {
      invalidate(queryKeys.notifications.all);
      if (data?.updated) toastSuccess(`${data.updated} notification${data.updated === 1 ? "" : "s"} marked read`);
    },
    onError: (error) => toastApiError(error, "Could not mark your notifications read"),
  });
}
