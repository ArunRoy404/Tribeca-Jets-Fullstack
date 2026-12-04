"use client";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { reimbursementsService } from "@/services/reimbursements.service";
import { toastApiError, toastSuccess } from "@/lib/toast";
import { queryPresets } from "@/config/query.config";
import { queryKeys } from "@/lib/queryKeys";
export function useReimbursements(params,options={}) {return useQuery({queryKey:queryKeys.reimbursements.list(params),queryFn:()=>reimbursementsService.list(params),placeholderData:keepPreviousData,...queryPresets.standard,...options});}
export function useReimbursement(id) {return useQuery({queryKey:queryKeys.reimbursements.detail(id),queryFn:()=>reimbursementsService.detail(id),enabled:!!id,...queryPresets.standard});}
export function useReimbursementStats(options={}) {return useQuery({queryKey:queryKeys.reimbursements.stats,queryFn:reimbursementsService.stats,...queryPresets.standard,...options});}
export function useReimbursementMutation(kind,onSaved) {
 const client=useQueryClient();
 return useMutation({mutationFn:reimbursementsService[kind],onSuccess:result=>{
  for(const queryKey of [queryKeys.reimbursements.all,queryKeys.transactions.all,queryKeys.reports.all,queryKeys.notifications.all]) client.invalidateQueries({queryKey});
  toastSuccess("Reimbursement updated");onSaved?.(result);
 },onError:error=>toastApiError(error,"Could not update reimbursement")});
}
