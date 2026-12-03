"use client";

import { useMutation } from "@tanstack/react-query";
import { commissionsService } from "@/services/commissions.service";
import { invalidate } from "@/lib/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { toastApiError, toastSuccess } from "@/lib/toast";

/** Adds a broker rate change (append-only). */
export function useCreateRate() {
  return useMutation({
    mutationFn: (payload) => commissionsService.createRate(payload),
    onSuccess: () => {
      invalidate(queryKeys.commissions.all);
      toastSuccess("Commission rates saved");
    },
    onError: (error) => toastApiError(error, "Could not save the rates"),
  });
}
