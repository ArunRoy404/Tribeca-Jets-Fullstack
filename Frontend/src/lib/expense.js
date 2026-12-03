import { optionalText, optionalNumber } from "@/lib/form";
export const EXPENSE_CATEGORIES=[{value:"CATERING",label:"Catering"},{value:"TRANSPORTATION",label:"Transportation"},{value:"OTHER",label:"Other"}];
export const expenseCategory = category => EXPENSE_CATEGORIES.find(c=>c.value===category)?.label ?? category;
export function expensePayload(form,initial,canApprove) {
 const editing=Boolean(initial?.id), options={editing};
 return {
  ...(editing?{id:initial.id}:{tripId:form.tripId}),
  category:form.category,description:optionalText(form.description,options),amount:optionalNumber(form.amount),
  incurredOn:optionalText(form.incurredOn,options),
  ...(!editing || form.receiptUrl !== initial.receiptUrl ? {receiptUrl:form.receiptUrl || (editing?null:undefined)}:{}),
  ...(canApprove?{includedInProfit:form.includedInProfit}:{}),
 };
}

