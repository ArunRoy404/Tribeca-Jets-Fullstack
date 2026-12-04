"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { queryPresets } from "@/config/query.config";
import { tripsService } from "@/services/trips.service";
import { queryKeys } from "@/lib/queryKeys";
import { invalidate } from "@/lib/queryClient";
import { toastApiError, toastSuccess } from "@/lib/toast";

export function useTripTransfers(params, options = {}) {
  return useQuery({ queryKey: queryKeys.trips.transfers(params), queryFn: () => tripsService.transfers(params), placeholderData: keepPreviousData, ...queryPresets.standard, ...options });
}

export function useTransferTrip() {
  const router = useRouter();
  return useMutation({
    mutationFn: ({ action, id, ...data }) => tripsService.transferAction(action, id, data),
    onSuccess: (data, { action }) => {
      invalidate(queryKeys.trips.all, queryKeys.commissions.all, queryKeys.clients.all, queryKeys.notes.all, queryKeys.tasks.all, queryKeys.notifications.all, queryKeys.reports.all);
      toastSuccess(data?.warning || "Trip transfer updated");
      if (action === "transfer" || action === "approve") router.push("/dashboard/trips?tab=TRANSFERS");
    },
    onError: error => toastApiError(error, "Could not update the transfer"),
  });
}
