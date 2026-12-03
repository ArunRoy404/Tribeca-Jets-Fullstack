"use client";
import { useQuery } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useFetEntry(id) {
  return useQuery({
    queryKey: queryKeys.fet.detail(id),
    queryFn: () => fetService.detail(id),
    enabled: Boolean(id),
    ...queryPresets.standard,
  });
}
