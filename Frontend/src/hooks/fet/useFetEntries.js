"use client";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useFetEntries(params, options = {}) {
  return useQuery({
    queryKey: queryKeys.fet.list(params),
    queryFn: () => fetService.list(params),
    placeholderData: keepPreviousData,
    ...queryPresets.standard,
    ...options,
  });
}
