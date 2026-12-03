"use client";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { expensesService } from "@/services/expenses.service";
import { queryKeys } from "@/lib/queryKeys";
import { queryPresets } from "@/config/query.config";
export function useExpenses(params,options={}) {
 return useQuery({queryKey:queryKeys.expenses.list(params),queryFn:()=>expensesService.list(params),placeholderData:keepPreviousData,...queryPresets.standard,...options});
}

