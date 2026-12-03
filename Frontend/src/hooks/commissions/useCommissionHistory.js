"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commissionsService } from "@/services/commissions.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";

/** A page of the permanent commission history (B14a, A2). Needs Set rates & overrides. */
export function useCommissionHistory(params, options = {}) {
  return useQuery({
    queryKey: queryKeys.commissions.history(params),
    queryFn: () => commissionsService.history(params),
    placeholderData: keepPreviousData,
    ...queryPresets.standard,
    ...options,
  });
}
