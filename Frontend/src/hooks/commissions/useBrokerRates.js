"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { commissionsService } from "@/services/commissions.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";

/** A broker's commission rates (B14a). `{ current }` only when a broker reads their own. */
export function useBrokerRates(brokerId, params = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.commissions.rates(brokerId, params),
    queryFn: () => commissionsService.rates({ brokerId, ...params }),
    enabled: Boolean(brokerId),
    placeholderData: keepPreviousData,
    ...queryPresets.standard,
    ...options,
  });
}
