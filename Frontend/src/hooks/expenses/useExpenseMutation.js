"use client";
import { useMutation } from "@tanstack/react-query";
import { expensesService } from "@/services/expenses.service";
import { queryKeys } from "@/lib/queryKeys";
import { invalidate } from "@/lib/queryClient";
import { toastApiError, toastSuccess } from "@/lib/toast";
/** Financial writes refresh every owner view and commission estimate together. */
export function useExpenseMutation(action,onSaved) {
 return useMutation({mutationFn:expensesService[action],onSuccess:result=>{
  invalidate(queryKeys.expenses.all,queryKeys.trips.all,queryKeys.commissions.all,queryKeys.reports.all,queryKeys.dashboard.all,queryKeys.notes.all);
  toastSuccess("Expenses updated"); onSaved?.(result);
 },onError:e=>toastApiError(e,"Could not update expense")});
}

