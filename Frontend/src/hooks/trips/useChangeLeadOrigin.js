"use client";

import { useMutation } from "@tanstack/react-query";
import { tripsService } from "@/services/trips.service";
import { invalidate } from "@/lib/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { toastApiError, toastInfo, toastSuccess } from "@/lib/toast";

/** Changes a booking's lead origin (B14a). Says so when the commission was left as it was. */
export function useChangeLeadOrigin() {
  return useMutation({
    mutationFn: (payload) => tripsService.changeLeadOrigin(payload),
    onSuccess: (data) => {
      invalidate(queryKeys.trips.all);
      invalidate(queryKeys.commissions.all, queryKeys.reports.all);
      if (data?.commissionUnchanged) toastInfo("Lead origin changed", data?.commissionUnchangedReason);
      else toastSuccess("Lead origin changed");
    },
    onError: (error) => toastApiError(error, "Could not change the lead origin"),
  });
}
