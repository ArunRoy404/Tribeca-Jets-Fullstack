"use client";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useIrsPayments(params) {
  return useQuery({
    queryKey: queryKeys.fet.irsList(params),
    queryFn: () => fetService.irsList(params),
    placeholderData: keepPreviousData,
    ...queryPresets.standard,
  });
}
