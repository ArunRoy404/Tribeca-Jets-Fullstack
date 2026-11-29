"use client";

import { useMutation } from "@tanstack/react-query";
import { notificationsService } from "@/services/notifications.service";
import { invalidate } from "@/lib/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { toastApiError } from "@/lib/toast";

/** Marks one notice read — quietly: opening it is the confirmation. */
export function useMarkNotificationRead() {
  return useMutation({
    mutationFn: (id) => notificationsService.markRead(id),
    onSuccess: () => invalidate(queryKeys.notifications.all),
    onError: (error) => toastApiError(error, "Could not mark this notification read"),
  });
}
