"use client";

import { useMutation } from "@tanstack/react-query";
import { tripsService } from "@/services/trips.service";
import { invalidate } from "@/lib/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { toastApiError, toastSuccess } from "@/lib/toast";

export function useUpdateTrip() {
  return useMutation({
    mutationFn: (payload) => tripsService.update(payload),
    onSuccess: (data) => {
      if (data?.warning) toastSuccess(data.warning);
      if (data?.fetOverrideRetained) toastSuccess("The itinerary default changed; the existing FET override was retained.");
      invalidate(queryKeys.trips.all, queryKeys.notes.all, queryKeys.clients.all, queryKeys.commissions.all, queryKeys.reports.all);
      toastSuccess(`TJ-${data?.reference} saved`);
    },
    onError: (error) => toastApiError(error, "Could not save this trip"),
  });
}
