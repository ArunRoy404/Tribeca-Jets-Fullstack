"use client";
import Link from "next/link";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import { useReimbursements } from "@/hooks/reimbursements";
import { useReimbursementTableParams } from "@/hooks/reimbursements/useReimbursementTableParams";
import { useDebouncedParam } from "@/hooks/common/useTableQueryParams";
import { REIMBURSEMENT_STATUSES, REIMBURSEMENT_CATEGORIES, reimbursementStatus, reimbursementCategory } from "@/lib/reimbursement";
import { formatMoneyExact } from "@/lib/money";
import { formatCalendarDate } from "@/lib/date";
import CommonCard from "@/components/common/CommonCard";
import RestoredBadge from "@/components/common/RestoredBadge";
import { toArchiveFields } from "@/lib/archive";
import StatusBadge from "@/components/common/StatusBadge";
import CommonSelect from "@/components/common/CommonSelect";
import DatePicker from "@/components/common/DatePicker";
import ReferralAgentPicker from "@/components/users/ReferralAgentPicker";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import SearchInput from "@/components/table/common/SearchInput";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import { Button } from "@/components/ui/button";
import { reimbursementsExportUrl } from "@/services/reimbursements.service";
import ReimbursementStats from "./ReimbursementStats";
const money=n=>n==null?"—":formatMoneyExact(n);
export default function ReimbursementList({portal=false,agentId}) {
 const {canAccess,isPending}=usePermissions();
 const state=useReimbursementTableParams(portal),v=state.values,set=state.setters;
 const params={...state.queryParams,...(!portal?{status:v.tab==="ALL"||v.tab==="ARCHIVED"?undefined:v.tab,archived:v.tab==="ARCHIVED"}:{}),...(agentId?{agentId}:{})};
 const query=useReimbursements(params);const rows=(query.data?.data??[]).map(r=>({...r,...toArchiveFields(r)})),meta=query.data?.meta;
 const [draft,setDraft]=useDebouncedParam(v.search,set.setSearch);
 const base=portal?"/portal/expenses":"/dashboard/reimbursements";
 if(isPending) return <TableStatus isLoading/>;
 if(!canAccess(Module.REIMBURSEMENTS,Action.VIEW)) return <p>You do not have permission to view reimbursements.</p>;
 return <div className="flex flex-col gap-5 w-full">
  <div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-xl font-semibold">{portal?"My expenses":"Reimbursements"}</h2>
   {portal&&canAccess(Module.REIMBURSEMENTS,Action.CREATE)&&<Button render={<Link href={`${base}/new`}/>} nativeButton={false}>Submit expense</Button>}
  </div>
  {!agentId&&<ReimbursementStats portal={portal}/>}
  <CommonCard className="p-0 overflow-hidden w-full">
   {!portal&&<div role="tablist" className="flex flex-wrap gap-2 p-3 border-b border-border">
    {[...REIMBURSEMENT_STATUSES,{value:"ALL",label:"All"},{value:"ARCHIVED",label:"Archived"}].map(t=><Button key={t.value} role="tab" aria-selected={v.tab===t.value} variant={v.tab===t.value?"default":"outline"} size="sm" onClick={()=>set.setTab(t.value)}>{t.label}</Button>)}
   </div>}
   <div className="flex flex-wrap gap-2 items-center p-4 border-b border-border">
    <SearchInput placeholder="Reference, description or agent" value={draft} onChange={e=>setDraft(e.target.value)}/>
    {portal&&<CommonSelect className="w-full sm:w-48" placeholder="All statuses" ariaLabel="Status" value={v.status} onChange={set.setStatus} options={[{value:"",label:"All statuses"},...REIMBURSEMENT_STATUSES]}/>}
    {!portal&&<><CommonSelect className="w-full sm:w-44" placeholder="All categories" ariaLabel="Category" value={v.category} onChange={set.setCategory} options={[{value:"",label:"All categories"},...REIMBURSEMENT_CATEGORIES]}/>
     {!agentId&&<ReferralAgentPicker variant="filter" placeholder="All agents" clearLabel="All agents" value={v.agentId} onChange={set.setAgentId} allowClear/>}
     <div><p className="text-xs">Expense date from</p><DatePicker value={v.from} onChange={set.setFrom}/></div>
     <div><p className="text-xs">Expense date through</p><DatePicker value={v.to} onChange={set.setTo}/></div>
     {canAccess(Module.REIMBURSEMENTS,Action.EXPORT)&&["csv","xlsx"].map(f=><a key={f} href={reimbursementsExportUrl(params,f)} className="text-sm text-purple underline">Export {f.toUpperCase()}</a>)}
    </>}
    <PageSizeSelect value={v.limit} onChange={set.setLimit}/>
   </div>
   {query.isPending||query.error||!rows.length?<TableStatus isLoading={query.isPending} error={query.error} isEmpty={!rows.length} emptyMessage="No reimbursement requests" onRetry={query.refetch}/>:<>
    <div className="hidden lg:block overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-secondary"><tr>{["Reference",...(!portal?["Agent"]:[]),"Expense date","Category","Requested","Approved","Status","Paid date",...(v.tab==="ARCHIVED"?["Archived"]:[])].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t border-border"><td className="p-3"><Link className="text-purple underline" href={`${base}/${r.id}`}>RMB-{r.reference}</Link>{r.isRestored&&<RestoredBadge at={r.restoredAtLabel} by={r.restoredByName}/>}</td>{!portal&&<td className="p-3">{r.agent?.firstName} {r.agent?.lastName}</td>}<td className="p-3">{formatCalendarDate(r.expenseDate)}</td><td className="p-3">{reimbursementCategory(r.category)}</td><td className="p-3">{money(r.amount)}</td><td className="p-3">{money(r.approvedAmount)}</td><td className="p-3"><StatusBadge status={reimbursementStatus(r.status)}/></td><td className="p-3">{formatCalendarDate(r.paidAt)}</td>{v.tab==="ARCHIVED"&&<td className="p-3">{r.deletedAtLabel}<br/>{r.deletedByName}</td>}</tr>)}</tbody></table></div>
    <div className="grid gap-3 p-3 lg:hidden">{rows.map(r=><div key={r.id} className="border border-border rounded p-4 flex flex-col gap-2"><Link className="text-purple underline" href={`${base}/${r.id}`}>RMB-{r.reference}</Link>{!portal&&<p>{r.agent?.firstName} {r.agent?.lastName}</p>}<StatusBadge status={reimbursementStatus(r.status)}/><p>{formatCalendarDate(r.expenseDate)} · {reimbursementCategory(r.category)}</p><p>Requested {money(r.amount)} · Approved {money(r.approvedAmount)}</p><p>Paid {formatCalendarDate(r.paidAt)}</p>{r.isArchived&&<p className="text-xs">Archived {r.deletedAtLabel} by {r.deletedByName}</p>}{r.isRestored&&<RestoredBadge at={r.restoredAtLabel} by={r.restoredByName}/>}</div>)}</div>
   </>}
   <TablePagination totalCount={meta?.total??0} itemLabel="requests" page={v.page} pageCount={meta?.totalPages??1} onPrev={()=>state.goToPage(v.page-1)} onNext={()=>state.goToPage(v.page+1,meta?.totalPages)} onPageChange={p=>state.goToPage(p,meta?.totalPages)}/>
  </CommonCard>
 </div>;
}
