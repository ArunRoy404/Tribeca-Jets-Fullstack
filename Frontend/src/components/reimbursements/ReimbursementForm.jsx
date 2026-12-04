"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import DatePicker from "@/components/common/DatePicker";
import FileUpload from "@/components/common/FileUpload";
import { Button } from "@/components/ui/button";
import ExpenseReceipt from "@/components/expenses/ExpenseReceipt";
import { useReimbursementMutation } from "@/hooks/reimbursements";
import { REIMBURSEMENT_CATEGORIES } from "@/lib/reimbursement";
import { toDateInput } from "@/lib/date";
import { optionalNumber, optionalText } from "@/lib/form";
import { usePermissions } from "@/hooks/common/usePermissions";
import { useUnsavedChangesGuard } from "@/hooks/common/useUnsavedChangesGuard";
import { Module, Action } from "@/lib/access";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import TableStatus from "@/components/table/common/TableStatus";
import ReferralPicker from "./ReferralPicker";
export default function ReimbursementForm({initial}) {
 const router=useRouter();
 const {canAccess,isPending}=usePermissions();
 const [original]=useState({expenseDate:toDateInput(initial?.expenseDate),category:initial?.category??"",categoryOther:initial?.categoryOther??"",amount:initial?.amount??"",description:initial?.description??"",businessPurpose:initial?.businessPurpose??"",receiptUrl:initial?.receiptUrl??"",referralId:initial?.referralId??"",response:""});
 const [form,setForm]=useState(original);
 const [error,setError]=useState("");const set=(k,v)=>setForm(f=>({...f,[k]:v}));
 const mutation=useReimbursementMutation("save",r=>router.push(`/portal/expenses/${r.id}`));
 const guard=useUnsavedChangesGuard(!mutation.isSuccess&&JSON.stringify(form)!==JSON.stringify(original));
 const info=initial?.status==="INFO_REQUESTED";const note=initial?.events?.filter(e=>e.toStatus==="INFO_REQUESTED").at(-1)?.note;
 const submit=e=>{e.preventDefault();if(!form.expenseDate||!form.category||!form.receiptUrl) {setError("Choose a date, category and receipt");return;}
  const payload={expenseDate:form.expenseDate,category:form.category,amount:optionalNumber(form.amount),description:form.description,businessPurpose:form.businessPurpose,receiptUrl:form.receiptUrl,
   categoryOther:optionalText(form.category==="OTHER"?form.categoryOther:"",{editing:!!initial}),referralId:optionalText(form.referralId,{editing:!!initial}),response:optionalText(form.response)};
  mutation.mutate({...payload,...(initial?{id:initial.id}:{})});
 };
 if(isPending) return <TableStatus isLoading/>;
 if(!canAccess(Module.REIMBURSEMENTS,Action.CREATE)) return <p>You do not have permission to submit or edit expenses.</p>;
 return <form onSubmit={submit} className="flex flex-col gap-4 max-w-2xl w-full rounded-md border border-border bg-card p-4 sm:p-6">
  <h2 className="text-xl font-semibold">{initial?"Edit expense":"Submit expense"}</h2>
  {info&&<p className="rounded bg-warning/10 p-3">More information required: {note??"—"}</p>}
  <div><p className="text-sm mb-2">Expense date (required)</p><DatePicker value={form.expenseDate} onChange={v=>set("expenseDate",v)}/></div>
  <div><p className="text-sm mb-2">Category (required)</p><CommonSelect value={form.category} onChange={v=>set("category",v)} options={REIMBURSEMENT_CATEGORIES}/></div>
  {form.category==="OTHER"&&<CommonInput name="categoryOther" label="Other category (required)" required maxLength={100} value={form.categoryOther} onChange={e=>set("categoryOther",e.target.value)}/>}
  <CommonInput name="amount" label="Amount, USD (required)" type="number" required min="0.01" step="0.01" value={form.amount} onChange={e=>set("amount",e.target.value)}/>
  <CommonInput type="textarea" name="description" label="Description (required)" required maxLength={500} value={form.description} onChange={e=>set("description",e.target.value)}/>
  <CommonInput type="textarea" name="businessPurpose" label="Business purpose (required)" required maxLength={500} value={form.businessPurpose} onChange={e=>set("businessPurpose",e.target.value)}/>
  {initial?.receiptFileUrl&&form.receiptUrl===initial.receiptUrl&&<ExpenseReceipt expense={initial}/>}
  <FileUpload kind="document" visibility="PRIVATE" accept="application/pdf,image/jpeg,image/png" value={form.receiptUrl!==initial?.receiptUrl?form.receiptUrl:undefined} onUploaded={f=>set("receiptUrl",f?.url??"")} onRemove={()=>set("receiptUrl","")} buttonLabel="Attach receipt (required)"/>
  <p className="text-sm text-muted-foreground">Receipt format: PDF, JPG or PNG.</p>
  <ReferralPicker value={form.referralId} onChange={v=>set("referralId",v??"")}/>
  {info&&<CommonInput type="textarea" name="response" label="Your response" maxLength={1000} value={form.response} onChange={e=>set("response",e.target.value)}/>}
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  <div className="flex gap-2 justify-end"><Button type="button" variant="outline" onClick={()=>guard.requestLeave(()=>router.back())}>Cancel</Button><Button disabled={mutation.isPending} type="submit">{info?"Resubmit":"Save expense"}</Button></div>
  <ConfirmDialog {...guard.dialog}/>
 </form>;
}
