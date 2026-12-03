"use client";
import { useMutation } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { getQueryClient } from "@/lib/queryClient";
import { toastApiError, toastSuccess } from "@/lib/toast";
export function useFetAction(action) {
  return useMutation({
    mutationFn: fetService[action],
    onSuccess: () => {
      getQueryClient().invalidateQueries({ queryKey: queryKeys.fet.all });
      toastSuccess("FET ledger updated");
    },
    onError: (error) => toastApiError(error, "Could not update FET ledger"),
  });
}
