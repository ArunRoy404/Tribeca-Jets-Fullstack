"use client";
import { useQuery } from "@tanstack/react-query";
import { expensesService } from "@/services/expenses.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useExpenseStats(params,options={}) {
 return useQuery({queryKey:queryKeys.expenses.stats(params),queryFn:()=>expensesService.stats(params),...queryPresets.standard,...options});
}

