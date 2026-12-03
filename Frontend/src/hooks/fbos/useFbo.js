"use client";
import { useQuery } from "@tanstack/react-query";
import { fbosService } from "@/services/fbos.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useFbo(id, options = {}) {
  return useQuery({
    queryKey: queryKeys.fbos.detail(id),
    queryFn: () => fbosService.detail(id),
    enabled: Boolean(id),
    ...queryPresets.standard,
    ...options,
  });
}
