"use client";
import { useEffect } from "react";
import { useQuery, useMutation, keepPreviousData } from "@tanstack/react-query";
import { fetService } from "@/services/fet.service";
import { queryKeys } from "@/lib/queryKeys";
import { getQueryClient } from "@/lib/queryClient";
import { toastApiError } from "@/lib/toast";
export function useFetReportDefaults(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.fet.all, "report-defaults"],
    queryFn: fetService.reportDefaults,
    enabled,
  });
}
export function useFetReports(params) {
  return useQuery({
    queryKey: [...queryKeys.fet.all, "reports", params],
    queryFn: () => fetService.reports(params),
    placeholderData: keepPreviousData,
    refetchInterval: 5000,
  });
}
export function useFetReport(id) {
  const query = useQuery({
    queryKey: [...queryKeys.fet.all, "report", id],
    queryFn: () => fetService.report(id),
    enabled: Boolean(id),
    refetchInterval: 5000,
  });
  const sentAt = query.data?.sentAt;
  useEffect(() => {
    if (!sentAt) return;
    const client = getQueryClient();
    client.invalidateQueries({ queryKey: [...queryKeys.fet.all, "list"] });
    client.invalidateQueries({ queryKey: [...queryKeys.fet.all, "summary"] });
  }, [id, sentAt]);
  return query;
}
export function useFetReportAction(action) {
  return useMutation({
    mutationFn: fetService[action],
    onSuccess: () =>
      getQueryClient().invalidateQueries({ queryKey: queryKeys.fet.all }),
    onError: (e) => toastApiError(e, "Could not update FET report"),
  });
}
