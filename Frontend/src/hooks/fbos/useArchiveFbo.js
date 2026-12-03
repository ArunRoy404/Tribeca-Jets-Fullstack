"use client";
import { useMutation } from "@tanstack/react-query";
import { fbosService } from "@/services/fbos.service";
import { queryKeys } from "@/lib/queryKeys";
import { invalidate } from "@/lib/queryClient";
import { toastSuccess, toastApiError } from "@/lib/toast";
export function useArchiveFbo() {
  return useMutation({
    mutationFn: fbosService.remove,
    onSuccess: () => {
      invalidate(queryKeys.fbos.all);
      invalidate(queryKeys.airports.all);
      invalidate(queryKeys.trips.all);
      invalidate(queryKeys.itineraries.all);
      toastSuccess("FBO archived");
    },
    onError: (error) => toastApiError(error, "Could not remove FBO"),
  });
}
