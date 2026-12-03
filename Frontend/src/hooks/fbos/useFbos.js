"use client";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { fbosService } from "@/services/fbos.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useFbos(params, options = {}) {
  return useQuery({
    queryKey: queryKeys.fbos.list(params),
    queryFn: () => fbosService.list(params),
    placeholderData: keepPreviousData,
    ...queryPresets.standard,
    ...options,
  });
}
