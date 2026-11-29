"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { scheduleService } from "@/services/schedule.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
import { scheduleWindow, toDueDate } from "@/lib/schedule";
import { toISODate } from "@/lib/date";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { useScheduleParams } from "./useScheduleParams";

/**
 * Invoice and operator bill due dates for the window the calendar shows.
 *
 * Each kind needs its own module's VIEW; the API reads only what the caller
 * may see, and this hook does not ask at all when they may see neither.
 * `mayView` decides whether the toolbar offers the toggle.
 */
export function useScheduleDueDates() {
  const params = useScheduleParams();
  const { canAccess } = usePermissions();
  const mayView = canAccess(Module.RECEIVABLES, Action.VIEW) || canAccess(Module.OPERATOR_PAYMENTS, Action.VIEW);
  const range = scheduleWindow(params.view, params.currentDate);
  const enabled = Boolean(mayView && params.showDueDates && range);

  const query = useQuery({
    queryKey: queryKeys.schedule.dueDates(range),
    queryFn: () => scheduleService.dueDates(range),
    enabled,
    placeholderData: keepPreviousData,
    ...queryPresets.standard,
  });

  const byDay = useMemo(() => {
    const map = new Map();
    if (!enabled) return map;
    for (const row of query.data?.data ?? []) {
      const due = toDueDate(row);
      if (!due?.date) continue;
      if (!map.has(due.date)) map.set(due.date, []);
      map.get(due.date).push(due);
    }
    return map;
  }, [enabled, query.data?.data]);

  return {
    ...query,
    mayView,
    /** A day's due dates: client payments first, then operator bills. */
    dueFor: (date) => byDay.get(toISODate(date)) ?? [],
  };
}
