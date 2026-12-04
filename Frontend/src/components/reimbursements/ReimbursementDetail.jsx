"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReimbursement, useReimbursementMutation } from "@/hooks/reimbursements";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import { reimbursementStatus, reimbursementCategory } from "@/lib/reimbursement";
import { formatMoneyExact } from "@/lib/money";
import { formatCalendarDate } from "@/lib/date";
import { formatTimestamp } from "@/lib/archive";
import { formatPaymentMethod } from "@/lib/payment";
import TableStatus from "@/components/table/common/TableStatus";
import StatusBadge from "@/components/common/StatusBadge";
import CommonInput from "@/components/common/CommonInput";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import PaymentForm from "@/components/common/payments/PaymentForm";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import ExpenseReceipt from "@/components/expenses/ExpenseReceipt";
import ReimbursementForm from "./ReimbursementForm";
export default function ReimbursementDetail({id,portal=false,edit=false}) {
 const query=useReimbursement(id),r=query.data;
 const {canAccess,isPending}=usePermissions();const router=useRouter();
 const [action,setAction]=useState("");const [note,setNote]=useState("");const [amount,setAmount]=useState("");const [confirm,setConfirm]=useState(null);const [error,setError]=useState("");
 const mutation=useReimbursementMutation("action",()=>{setConfirm(null);setAction("");setNote("");if(action==="withdraw") router.push("/portal/expenses");});
 if(isPending||query.isPending||query.error) return <TableStatus isLoading={isPending||query.isPending} error={query.error} onRetry={query.refetch}/>;
 if(!canAccess(Module.REIMBURSEMENTS,Action.VIEW)) return <p>You do not have permission to view reimbursements.</p>;
 if(edit) return ["PENDING","INFO_REQUESTED"].includes(r.status)?<ReimbursementForm initial={r}/>:<p>This request can no longer be edited.</p>;
 const open=["PENDING","INFO_REQUESTED"].includes(r.status)&&!r.deletedAt;
 const decisions=[];
 if(!portal&&!r.deletedAt&&canAccess(Module.REIMBURSEMENTS,Action.APPROVE)) {
  if(r.status==="PENDING") decisions.push(["approve","Approve"],["request-info","Request information"]);
  if(open) decisions.push(["decline","Decline"]);
  if(r.status==="DECLINED") decisions.push(["reopen","Reopen"]);
 }
 if(!portal&&!r.deletedAt&&canAccess(Module.REIMBURSEMENTS,Action.PAY)) {
  if(r.status==="APPROVED") decisions.push(["pay","Record payment"]);
  if(r.status==="PAID") decisions.push(["unpay","Undo payment"]);
 }
 if(!portal&&r.deletedAt&&canAccess(Module.REIMBURSEMENTS,Action.ARCHIVE)) decisions.push(["restore","Restore"]);
 if(portal&&open&&canAccess(Module.REIMBURSEMENTS,Action.CREATE)) decisions.push(["withdraw","Withdraw"]);
 const prepare=()=>{
  const needsNote=["decline","request-info","reopen","unpay"].includes(action)||(action==="approve"&&Number(amount)<r.amount);
  if(needsNote&&!note.trim()) {setError("A note is required");return;}
  if(action==="approve"&&(!amount||Number(amount)<=0||Number(amount)>r.amount)) {setError("Enter an approved amount above zero and no higher than the request");return;}
  setConfirm({id,action,...(action==="approve"?{approvedAmount:Number(amount)}:{}),...(note.trim()?{note:note.trim()}:{})});
 };
 const base=portal?"/portal/expenses":"/dashboard/reimbursements";
 return <div className="flex flex-col gap-5 w-full">
  <Link className="text-purple underline" href={base}>Back to {portal?"expenses":"reimbursements"}</Link>
  <div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl font-semibold">RMB-{r.reference}</h2><StatusBadge status={reimbursementStatus(r.status)}/>{r.deletedAt&&<span>Archived</span>}</div>
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
   <section className="rounded-md border border-border bg-card p-4 sm:p-6 space-y-3">
    {!portal&&<p>Agent: {canAccess(Module.LEADS_AGENTS,Action.VIEW)?<Link className="text-purple underline" href={`/dashboard/leads-agents/${r.agentId}`}>{r.agent?.firstName} {r.agent?.lastName}</Link>:<>{r.agent?.firstName} {r.agent?.lastName}</>}</p>}
    <p>Expense date: {formatCalendarDate(r.expenseDate)}</p><p>Category: {reimbursementCategory(r.category)} {r.categoryOther}</p>
    <p>Requested: {formatMoneyExact(r.amount)}</p><p>Approved: {r.approvedAmount==null?"—":formatMoneyExact(r.approvedAmount)}</p>
    <h3 className="font-semibold">Description</h3><p className="whitespace-pre-wrap break-words">{r.description}</p><h3 className="font-semibold">Business purpose</h3><p className="whitespace-pre-wrap break-words">{r.businessPurpose}</p>
    <h3 className="font-semibold">Receipt</h3><ExpenseReceipt expense={r}/>
    {r.referral&&<div>Related referral: RF-{r.referral.reference}
     {!portal&&<div className="flex flex-wrap gap-3">{r.referral.clientId&&canAccess(Module.CLIENTS,Action.VIEW)&&<Link className="text-purple underline" href={`/dashboard/clients/${r.referral.clientId}`}>Client</Link>}{r.referral.tripId&&canAccess(Module.TRIPS,Action.VIEW)&&<Link className="text-purple underline" href={`/dashboard/trips/${r.referral.tripId}`}>Trip {r.referral.trip?.reference?`TJ-${r.referral.trip.reference}`:""}</Link>}</div>}
    </div>}
    <p>Paid: {formatCalendarDate(r.paidAt)} · {formatPaymentMethod(r.method)}</p><p>Payment reference: {r.paymentReference??"—"}</p>
    {!portal&&r.decidedBy&&<p>Decision by {r.decidedBy.firstName} {r.decidedBy.lastName} · {formatTimestamp(r.decidedAt)}</p>}
   </section>
   <section className="rounded-md border border-border bg-card p-4 sm:p-6"><h3 className="text-lg font-semibold mb-4">History</h3><ol className="space-y-4">{r.events?.map(e=><li key={e.id} className="border-l-2 border-purple pl-3"><p className="font-semibold">{e.fromStatus?`${reimbursementStatus(e.fromStatus)} → `:""}{reimbursementStatus(e.toStatus)}</p><p className="text-xs text-muted-foreground">{e.actor} · {formatTimestamp(e.createdAt)}</p>{e.amount!=null&&<p>{formatMoneyExact(e.amount)}</p>}{e.note&&<p className="whitespace-pre-wrap break-words">{e.note}</p>}</li>)}</ol></section>
  </div>
  <div className="flex flex-wrap gap-2">{portal&&open&&canAccess(Module.REIMBURSEMENTS,Action.CREATE)&&<Button render={<Link href={`${base}/${id}/edit`}/>} nativeButton={false}>Edit expense</Button>}{decisions.map(([value,label])=><Button key={value} variant="outline" onClick={()=>{mutation.reset();setAction(value);setNote("");setAmount(String(r.amount));setError("");}}>{label}</Button>)}</div>
  {action&&action!=="pay"&&<section className="flex flex-col gap-3 max-w-xl border border-border rounded p-4"><h3 className="font-semibold">{decisions.find(d=>d[0]===action)?.[1]}</h3>
   {action==="approve"&&<CommonInput name="approvedAmount" label="Approved amount, USD" type="number" min="0.01" step="0.01" max={r.amount} value={amount} onChange={e=>setAmount(e.target.value)}/>}
   {!["withdraw","restore"].includes(action)&&<CommonInput name="decisionNote" label="Note to the agent" type="textarea" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/>}
   {error&&<p role="alert" className="text-destructive">{error}</p>}<div className="flex gap-2"><Button onClick={prepare}>Continue</Button><Button variant="outline" onClick={()=>setAction("")}>Cancel</Button></div>
  </section>}
  <Dialog open={action==="pay"&&!confirm} onOpenChange={v=>!v&&setAction("")}><DialogContent className="sm:max-w-xl"><PaymentForm title="Record reimbursement" summary={[{label:"Approved amount",value:formatMoneyExact(r.approvedAmount)}]} showAmount={false} showNotes={false} referenceMaxLength={100} dateLabel="Paid on (required)" onCancel={()=>setAction("")} onSubmit={p=>{if(!p.paidAt){setError("Choose a payment date");return;}setError("");setConfirm({id,action:"pay",paidAt:p.paidAt,method:p.method,...(p.reference?{paymentReference:p.reference}:{})});}}/>{error&&<p role="alert" className="text-destructive">{error}</p>}</DialogContent></Dialog>
  <ConfirmDialog open={!!confirm} onOpenChange={v=>!v&&setConfirm(null)} title={`Confirm ${action.replaceAll("-"," ")}`} description={`RMB-${r.reference}${confirm?.approvedAmount!=null?` · Approve ${formatMoneyExact(confirm.approvedAmount)}`:""}${confirm?.action==="pay"?` · Pay ${formatMoneyExact(r.approvedAmount)} on ${formatCalendarDate(confirm.paidAt)} by ${formatPaymentMethod(confirm.method)}${confirm.paymentReference?` · ${confirm.paymentReference}`:""}`:""}${confirm?.note?` · Note to the agent: ${confirm.note}`:""}. This action is kept in the request history.`} pending={mutation.isPending} error={mutation.error?.message} onConfirm={()=>mutation.mutate(confirm)}/>
 </div>;
}
