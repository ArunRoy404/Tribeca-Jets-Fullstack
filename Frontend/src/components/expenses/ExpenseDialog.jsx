"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import FileUpload from "@/components/common/FileUpload";
import DatePicker from "@/components/common/DatePicker";
import TripPicker from "@/components/trips/TripPicker";
import { Checkbox } from "@/components/ui/checkbox";
import { useCreateExpense, useUpdateExpense } from "@/hooks/expenses";
import { expensePayload, EXPENSE_CATEGORIES } from "@/lib/expense";
import { toDateInput } from "@/lib/date";
import ExpenseReceipt from "./ExpenseReceipt";
function Form({initial,tripId,canApprove,onClose}) {
 const [form,setForm]=useState({tripId:initial?.tripId ?? tripId ?? "",category:initial?.category ?? "CATERING",description:initial?.description ?? "",amount:initial?.amount == null?"":String(initial.amount),incurredOn:toDateInput(initial?.incurredOn),receiptUrl:initial?.receiptUrl ?? "",includedInProfit:initial?.includedInProfit ?? true});
 const set=(key,value)=>setForm(f=>({...f,[key]:value}));
 const create=useCreateExpense(onClose),update=useUpdateExpense(onClose),mutation=initial?.id?update:create;
 return <form className="flex flex-col gap-4" onSubmit={e=>{e.preventDefault();mutation.mutate(expensePayload(form,initial,canApprove));}}>
  {!initial?.id && !tripId && <div><p className="text-sm mb-2">Trip (required)</p><TripPicker value={form.tripId} onChange={v=>set("tripId",v)} /></div>}
  <CommonSelect value={form.category} onChange={v=>set("category",v)} options={EXPENSE_CATEGORIES} />
  <CommonInput name="expense-description" label={form.category==="OTHER"?"Description (required)":"Description (optional)"} required={form.category==="OTHER"} maxLength={200} value={form.description} onChange={e=>set("description",e.target.value)} />
  <CommonInput name="expense-amount" label="Amount (required)" type="number" min="0.01" step="0.01" required value={form.amount} onChange={e=>set("amount",e.target.value)} />
  <div><p className="text-sm mb-2">Incurred on (optional)</p><DatePicker value={form.incurredOn} onChange={v=>set("incurredOn",v)} /></div>
  {initial?.receiptFileUrl && form.receiptUrl===initial.receiptUrl && <ExpenseReceipt expense={initial}/>}
  <FileUpload kind="document" visibility="PRIVATE" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf" value={form.receiptUrl!==initial?.receiptUrl?form.receiptUrl:undefined} onUploaded={upload=>set("receiptUrl",upload?.url ?? "")} onRemove={()=>set("receiptUrl","")} buttonLabel="Upload receipt photo or PDF" />
  {form.receiptUrl && <Button type="button" variant="outline" onClick={()=>set("receiptUrl","")}>Clear receipt</Button>}
  {canApprove && <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.includedInProfit} onCheckedChange={v=>set("includedInProfit",Boolean(v))} />Included in profit</label>}
  {!canApprove && <p className="text-sm text-muted-foreground">New expenses count towards profit. Only an approver can include or exclude them.</p>}
  <div className="flex justify-end gap-2"><Button variant="outline" type="button" onClick={onClose}>Cancel</Button><Button type="submit" disabled={mutation.isPending || !form.tripId}>Save expense</Button></div>
 </form>;
}
export default function ExpenseDialog({open,onOpenChange,expense,tripId,canApprove}) {
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto"><DialogTitle>{expense?"Edit expense":"Add expense"}</DialogTitle>{open && <Form key={expense?.id ?? "new"} initial={expense} tripId={tripId} canApprove={canApprove} onClose={()=>onOpenChange(false)} />}</DialogContent></Dialog>;
}

