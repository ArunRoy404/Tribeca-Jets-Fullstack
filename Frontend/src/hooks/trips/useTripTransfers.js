"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { tripsService } from "@/services/trips.service";
import { queryKeys } from "@/lib/queryKeys";
import { invalidate } from "@/lib/queryClient";
import { toastApiError, toastSuccess } from "@/lib/toast";

export function useTripTransfers(params, options = {}) {
  return useQuery({ queryKey: [...queryKeys.trips.all, "transfers", params], queryFn: () => tripsService.transfers(params), ...options });
}

export function useTransferTrip() {
  return useMutation({
    mutationFn: ({ action, id, ...data }) => tripsService.transferAction(action, id, data),
    onSuccess: (data) => {
      invalidate(queryKeys.trips.all, queryKeys.commissions.all, queryKeys.clients.all, queryKeys.notes.all, queryKeys.tasks.all, queryKeys.notifications.all, queryKeys.reports.all);
      toastSuccess(data?.warning || "Trip transfer updated");
    },
    onError: error => toastApiError(error, "Could not update the transfer"),
  });
}
