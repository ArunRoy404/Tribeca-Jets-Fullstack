"use client";
import { useTableQueryParams, paginationFields, searchField, filterField, dateField } from "@/hooks/common/useTableQueryParams";
import { REIMBURSEMENT_STATUSES, REIMBURSEMENT_CATEGORIES } from "@/lib/reimbursement";
const common={...paginationFields(["createdAt","expenseDate","amount","reference","paidAt"]),search:searchField(),
 status:filterField(REIMBURSEMENT_STATUSES.map(x=>x.value)),category:filterField(REIMBURSEMENT_CATEGORIES.map(x=>x.value)),
 agentId:{default:"",parse:v=>/^[0-9a-f-]{36}$/i.test(v)?v:"",resetsPage:true},from:dateField(),to:dateField()};
const desk={...common,tab:{...filterField(["PENDING","INFO_REQUESTED","APPROVED","DECLINED","PAID","ALL","ARCHIVED"]),default:"PENDING",local:true}};
export function useReimbursementTableParams(portal=false) {return useTableQueryParams(portal?common:desk);}
