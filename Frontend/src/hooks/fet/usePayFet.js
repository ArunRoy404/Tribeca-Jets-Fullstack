"use client";
import { useMutation } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { getQueryClient } from "@/lib/queryClient";
import { formatMoneyExact } from "@/lib/money";
import { toastApiError, toastSuccess } from "@/lib/toast";

/** Records one IRS payment for the chosen entries. The difference is the API's. */
export function usePayFet() {
  return useMutation({
    mutationFn: fetService.pay,
    onSuccess: (data) => {
      getQueryClient().invalidateQueries({ queryKey: queryKeys.fet.all });
      const difference = Number(data?.difference ?? 0);
      toastSuccess(
        `${formatMoneyExact(data?.amount)} recorded as paid to the IRS`,
        difference === 0
          ? "Matches the entries' FET exactly."
          : `${formatMoneyExact(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than the entries' FET (${formatMoneyExact(data?.entryFet)}).`,
      );
    },
    onError: (error) => toastApiError(error, "Could not record the IRS payment"),
  });
}
