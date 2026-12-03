"use client";
import { useQuery } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useFetSummary(params, options = {}) {
  return useQuery({
    queryKey: queryKeys.fet.summary(params),
    queryFn: () => fetService.summary(params),
    ...queryPresets.standard,
    ...options,
  });
}
