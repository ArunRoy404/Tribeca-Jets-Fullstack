"use client";
import { useTableQueryParams, paginationFields, searchField, filterField, dateField } from "@/hooks/common/useTableQueryParams";
const id={default:"",parse:v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)?v:"",resetsPage:true};
const schema={
 ...paginationFields(["createdAt","amount","incurredOn"]),search:searchField(),
 archived:filterField(["true","false"]),tripId:id,clientId:id,brokerId:id,
 category:filterField(["CATERING","TRANSPORTATION","OTHER"]),
 includedInProfit:filterField(["true","false"]),hasReceipt:filterField(["true","false"]),
 from:dateField(),to:dateField(),
};
export function useExpenseTableParams(tripId) { return useTableQueryParams(schema,{pageKey:tripId?"expensesPage":"page"}); }

