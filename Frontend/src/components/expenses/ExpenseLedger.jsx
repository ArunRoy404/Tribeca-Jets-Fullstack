"use client";

import { useState } from "react";
import Link from "next/link";
import CommonCard from "@/components/common/CommonCard";
import SimpleStatsRow from "@/components/common/SimpleStatsRow";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import BulkDeleteDialog from "@/components/common/BulkDeleteDialog";
import RestoredBadge from "@/components/common/RestoredBadge";
import StatusBadge from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import FilterTabs from "@/components/table/common/FilterTabs";
import FilterDropdown from "@/components/table/common/FilterDropdown";
import SearchInput from "@/components/table/common/SearchInput";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import BulkDeleteButton from "@/components/table/common/BulkDeleteButton";
import RowActionsMenu from "@/components/table/common/RowActionsMenu";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import DatePicker from "@/components/common/DatePicker";
import TripPicker from "@/components/trips/TripPicker";
import ClientPicker from "@/components/clients/ClientPicker";
import BrokerPicker from "@/components/users/BrokerPicker";
import { useDebouncedParam } from "@/hooks/common/useTableQueryParams";
import { usePermissions } from "@/hooks/common/usePermissions";
import { useExpenses, useExpenseStats, useExpenseTableParams, useArchiveExpense, useRestoreExpense, useBulkArchiveExpenses, useBulkRestoreExpenses, useIncludeExpenses } from "@/hooks/expenses";
import { Module, Action } from "@/lib/access";
import { formatMoneyExact } from "@/lib/money";
import { formatCalendarDate } from "@/lib/date";
import { toArchiveFields } from "@/lib/archive";
import { displayName } from "@/lib/client";
import { getFullName } from "@/lib/user";
import { expenseCategory, EXPENSE_CATEGORIES } from "@/lib/expense";
import { expensesExportUrl } from "@/services/expenses.service";
import ExpenseDialog from "./ExpenseDialog";
import ExpenseReceipt from "./ExpenseReceipt";

const BOOL = [{value:"true",label:"Yes"},{value:"false",label:"No"}];
const SORTS = [{value:"createdAt",label:"Newest first"},{value:"amount",label:"Amount"},{value:"incurredOn",label:"Incurred date"}];
function Choice({label,value,options,onChange}) {
  return <FilterDropdown label={label} value={options.find(o=>o.value===value)?.label ?? label}
    options={[label,...options.map(o=>o.label)]} onChange={v=>onChange(options.find(o=>o.label===v)?.value ?? "")} />;
}

/** One ledger for the Finance vault and trip card: server-owned figures, URL filters and page selection. */
export default function ExpenseLedger({tripId,tripArchived=false}) {
  const p=useExpenseTableParams(tripId), v=p.values, s=p.setters;
  const query={...p.queryParams,...(tripId?{tripId}:{})}, archived=v.archived==="true";
  const {canAccess}=usePermissions(), may=a=>canAccess(Module.EXPENSES,a);
  const canArchive=may(Action.ARCHIVE) && !tripArchived;
  const canApprove=may(Action.APPROVE) && !tripArchived && !archived;
  const selectable=tripId ? (archived ? canArchive && may(Action.APPROVE) : canApprove) : canArchive;
  const {data,isPending,error,refetch}=useExpenses(query);
  const stats=useExpenseStats(query);
  const rows=data?.data ?? [], meta=data?.meta, key=JSON.stringify(query);
  const [draft,setDraft]=useDebouncedParam(v.search,s.setSearch);
  const [selection,setSelection]=useState({key,ids:[]});
  const selected=selection.key===key?selection.ids:[];
  const toggle=id=>setSelection({key,ids:selected.includes(id)?selected.filter(x=>x!==id):[...selected,id]});
  const clear=()=>setSelection({key,ids:[]});
  const [form,setForm]=useState(null),[target,setTarget]=useState(null),[bulkOpen,setBulkOpen]=useState(false);
  const afterArchive=()=>{setTarget(null);clear();};
  const afterBulk=()=>{setBulkOpen(false);clear();};
  const archive=useArchiveExpense(afterArchive),restore=useRestoreExpense(afterArchive);
  const bulkArchive=useBulkArchiveExpenses(afterBulk),bulkRestore=useBulkRestoreExpenses(afterBulk);
  const include=useIncludeExpenses(clear);
  const rowMutation=archived?restore:archive, bulkMutation=archived?bulkRestore:bulkArchive;
  const actions=r=>archived ? (canArchive?[{label:"Restore",onSelect:()=>setTarget(r)}]:[]) : [
    ...(may(Action.EDIT)&&!tripArchived?[{label:"Edit",onSelect:()=>setForm(r)}]:[]),
    ...(canArchive?[{label:"Remove",variant:"destructive",onSelect:()=>setTarget(r)}]:[]),
  ];
  const inclusion=(included,ids)=>include.mutate({tripId, included,...(ids?{ids}:{})});
  const tripColumns=tripId?[]:["Trip","Client","Broker"];
  const columns=[...tripColumns,"Category","Description","Amount",...(archived?["Removed on","Removed by"]:["Incurred on","Created by"]),"Receipt","In profit","Actions"];
  const cells=r=>{
    const a=toArchiveFields(r);
    return [
      ...(tripId?[]:[<div key="trip" className="flex flex-col gap-1"><Link href={`/dashboard/trips/${r.tripId}`} className="text-purple font-semibold">TJ-{r.trip.reference}</Link>{a.isRestored&&<RestoredBadge at={a.restoredAtLabel} by={a.restoredByName}/>}</div>,
      displayName(r.trip.client),getFullName(r.trip.assignedBroker) || "—"]),
      <div key="category" className="flex flex-col gap-1">{tripId && r.category==="OTHER"?`Other — ${r.description}`:expenseCategory(r.category)}{tripId&&a.isRestored&&<RestoredBadge at={a.restoredAtLabel} by={a.restoredByName}/>}</div>,r.description ?? "—",
      formatMoneyExact(r.amount),...(archived?[a.deletedAtLabel,a.deletedByName]:[formatCalendarDate(r.incurredOn),getFullName(r.createdBy) || "—"]),
      <ExpenseReceipt key="receipt" expense={r}/>,<StatusBadge key="included" status={r.includedInProfit?"Included":"Excluded"} />,
      actions(r).length?<RowActionsMenu key="actions" items={actions(r)}/>:null,
    ];
  };
  return <div className="flex flex-col gap-4 min-w-0">
    {!tripId && <SimpleStatsRow gridClassName="grid grid-cols-2" stats={[
      {label:"INCLUDED TOTAL",value:stats.data?formatMoneyExact(stats.data.included):"—",tone:"destructive"},
      {label:"EXCLUDED TOTAL",value:stats.data?formatMoneyExact(stats.data.excluded):"—",tone:"foreground"},
    ]}/>}
    {tripId && <p className="text-sm">Included {stats.data?formatMoneyExact(stats.data.included):"—"} · Excluded {stats.data?formatMoneyExact(stats.data.excluded):"—"}</p>}
    <CommonCard className="p-0 overflow-hidden min-w-0">
      <div className="flex flex-col gap-3 p-4 border-b">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs options={["Live","Archived"]} value={archived?"Archived":"Live"} onValueChange={x=>s.setArchived(x==="Archived"?"true":"")} />
          <div className="flex flex-wrap gap-2">
            {canArchive && <BulkDeleteButton count={selected.length} itemLabel="expenses" action={archived?"restore":"remove"} onClick={()=>setBulkOpen(true)}/>}
            {!archived && !tripArchived && may(Action.CREATE) && <Button size="sm" onClick={()=>setForm({})}>Add expense</Button>}
            {!tripId && may(Action.EXPORT) && ["csv","xlsx"].map(format=><Button key={format} size="sm" variant="outline" asChild><a href={expensesExportUrl(query,format)}>Export {format==="xlsx"?"Excel":"CSV"}</a></Button>)}
          </div>
        </div>
        {canApprove && tripId && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={include.isPending} onClick={()=>inclusion(true)}>Include all</Button>
          <Button size="sm" variant="outline" disabled={include.isPending} onClick={()=>inclusion(false)}>Exclude all</Button>
          {selected.length>0 && <><Button size="sm" variant="outline" onClick={()=>inclusion(true,selected)}>Include selected</Button><Button size="sm" variant="outline" onClick={()=>inclusion(false,selected)}>Exclude selected</Button></>}
        </div>}
        <div className="flex flex-wrap gap-2 items-center">
          <SearchInput size="sm" placeholder="Search description or TJ-1048…" value={draft ?? ""} onChange={e=>setDraft(e.target.value)}/>
          <Choice label="All categories" value={v.category} onChange={s.setCategory} options={EXPENSE_CATEGORIES}/>
          <Choice label="Included in profit: All" value={v.includedInProfit} onChange={s.setIncludedInProfit} options={BOOL}/>
          <Choice label="Has receipt: All" value={v.hasReceipt} onChange={s.setHasReceipt} options={BOOL}/>
          <Choice label="Newest first" value={v.sortBy} onChange={x=>s.setSortBy(x||"createdAt")} options={SORTS}/>
          <PageSizeSelect value={v.limit} onChange={s.setLimit}/>
        </div>
        {!tripId && <div className="flex flex-wrap gap-2">
          <TripPicker variant="filter" value={v.tripId} onChange={s.setTripId} allowClear clearLabel="All trips"/>
          <ClientPicker variant="filter" value={v.clientId} onChange={s.setClientId} allowClear clearLabel="All clients"/>
          <BrokerPicker variant="filter" value={v.brokerId} onChange={s.setBrokerId} allowClear clearLabel="All brokers"/>
          <DatePicker size="sm" value={v.from} onChange={s.setFrom} placeholder="Departure from"/>
          <DatePicker size="sm" value={v.to} onChange={s.setTo} placeholder="Departure through"/>
        </div>}
      </div>
      {isPending || error || !rows.length ? <TableStatus isLoading={isPending} error={error} isEmpty={!rows.length} emptyMessage={archived?"No archived expenses":"No expenses match these filters"} onRetry={refetch}/> : <>
        <div className="lg:hidden p-3 flex flex-col gap-3">{rows.map(r=><div key={r.id} className="border rounded-md p-3">
          {selectable && <Checkbox aria-label={`Select ${expenseCategory(r.category)} ${formatMoneyExact(r.amount)}`} checked={selected.includes(r.id)} onCheckedChange={()=>toggle(r.id)}/>}
          <dl className="grid grid-cols-2 gap-3 mt-2">{cells(r).map((cell,i)=><div key={columns[i]} className="min-w-0"><dt className="text-xs text-muted-foreground">{columns[i]}</dt><dd className="text-sm break-words mt-1">{cell}</dd></div>)}</dl>
        </div>)}</div>
        <div className="hidden lg:block overflow-x-auto"><Table><TableHeader><TableRow>
          {selectable && <TableHead><Checkbox aria-label="Select this page" checked={rows.length>0 && rows.every(r=>selected.includes(r.id))} onCheckedChange={checked=>setSelection({key,ids:checked?rows.map(r=>r.id):[]})}/></TableHead>}
          {columns.map(c=><TableHead key={c}>{c}</TableHead>)}
        </TableRow></TableHeader><TableBody>{rows.map(r=><TableRow key={r.id}>
          {selectable&&<TableCell><Checkbox aria-label={`Select ${expenseCategory(r.category)} ${formatMoneyExact(r.amount)}`} checked={selected.includes(r.id)} onCheckedChange={()=>toggle(r.id)}/></TableCell>}
          {cells(r).map((cell,i)=><TableCell key={columns[i]} className="text-xs">{cell}</TableCell>)}
        </TableRow>)}</TableBody></Table></div>
        <TablePagination totalCount={meta?.total ?? 0} itemLabel="expenses" page={meta?.page ?? 1} pageCount={meta?.totalPages ?? 1} onPageChange={n=>p.goToPage(n,meta.totalPages)} onPrev={()=>p.goToPage(meta.page-1,meta.totalPages)} onNext={()=>p.goToPage(meta.page+1,meta.totalPages)}/>
      </>}
    </CommonCard>
    <ExpenseDialog open={Boolean(form)} onOpenChange={open=>!open&&setForm(null)} expense={form?.id?form:null} tripId={tripId} canApprove={may(Action.APPROVE)}/>
    <ConfirmDialog open={Boolean(target)} onOpenChange={open=>!open&&setTarget(null)} title={archived?"Restore expense?":"Remove expense?"} description={target?`${expenseCategory(target.category)} · ${formatMoneyExact(target.amount)}. The receipt is preserved.`:""} confirmLabel={archived?"Restore":"Remove"} pending={rowMutation.isPending} onConfirm={()=>rowMutation.mutate(target.id)}/>
    <BulkDeleteDialog open={bulkOpen} onOpenChange={setBulkOpen} action={archived?"restore":"remove"} itemLabel="expenses" items={rows.filter(r=>selected.includes(r.id)).map(r=>({id:r.id,primary:`TJ-${r.trip.reference} · ${expenseCategory(r.category)} · ${formatMoneyExact(r.amount)}`,secondary:r.description}))} isPending={bulkMutation.isPending} onConfirm={()=>bulkMutation.mutate(selected)}/>
  </div>;
}

