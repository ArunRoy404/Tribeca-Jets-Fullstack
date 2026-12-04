"use client";

import Link from "next/link";
import { useTripTransfers } from "@/hooks/trips/useTripTransfers";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { formatTimestamp } from "@/lib/archive";
import { useTableQueryParams, paginationFields, filterField } from "@/hooks/common/useTableQueryParams";
import TableStatus from "@/components/table/common/TableStatus";
import TablePagination from "@/components/table/common/TablePagination";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import CommonSelect from "@/components/common/CommonSelect";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import TransferRequestActions from "./TransferRequestActions";

const STATUSES = ["PENDING", "APPROVED", "DECLINED", "WITHDRAWN", "CANCELLED"];
const { page: pageField, limit: limitField } = paginationFields(["createdAt"]);
const SCHEMA = { page: pageField, limit: limitField, transferStatus: { ...filterField([...STATUSES, "ALL"]), default: "PENDING", local: true } };
const name = person => person ? `${person.firstName} ${person.lastName}` : "Unassigned";

export default function TransferRequestsList() {
  const { canAccess } = usePermissions();
  const params = useTableQueryParams(SCHEMA);
  const { page, limit, transferStatus } = params.values;
  const { data, isPending, error, refetch } = useTripTransfers({ page, limit, ...(transferStatus !== "ALL" ? { status: transferStatus } : {}) });
  const rows = data?.data ?? [];
  const meta = data?.meta;
  const more = <TablePagination totalCount={meta?.total ?? 0} itemLabel="transfer requests" page={page} pageCount={meta?.totalPages ?? 1} onPageChange={next => params.goToPage(next, meta?.totalPages ?? 1)} onPrev={() => params.goToPage(page - 1, meta?.totalPages ?? 1)} onNext={() => params.goToPage(page + 1, meta?.totalPages ?? 1)} />;
  return <div>
    <div className="flex flex-wrap gap-3 p-4 items-center">
      <p className="text-sm">{canAccess(Module.TRIPS, Action.ASSIGN) ? "Transfer requests" : "Your transfer requests"}</p>
      <CommonSelect value={transferStatus} onChange={params.setters.setTransferStatus} options={[{ value: "ALL", label: "All decisions" }, ...STATUSES.map(value => ({ value, label: value.charAt(0) + value.slice(1).toLowerCase() }))]} />
      <PageSizeSelect value={limit} onChange={params.setters.setLimit} />
    </div>
    {isPending || error || !rows.length ? <TableStatus isLoading={isPending} error={error} isEmpty={!isPending && !error && !rows.length} emptyMessage="No transfer requests" onRetry={refetch} /> : <>
      <div className="hidden lg:block overflow-x-auto"><Table className="w-full text-sm"><TableHeader><TableRow className="text-left border-b border-border">{["Trip", "From / To", "Requested", "Note / Decision", "Status", "Actions"].map(label => <TableHead key={label} className="p-4">{label}</TableHead>)}</TableRow></TableHeader><TableBody>
        {rows.map(row => <TableRow key={row.id} className="border-b border-border"><TableCell className="p-4"><Link href={`/dashboard/trips/${row.tripId}`}>TJ-{row.trip.reference}</Link></TableCell><TableCell className="p-4">{name(row.fromBroker)} → {name(row.toBroker)}</TableCell><TableCell className="p-4">{name(row.createdBy)}<br />{formatTimestamp(row.createdAt)}</TableCell><TableCell className="p-4 max-w-xs break-words">{row.note || "—"}{row.decisionNote && <p>{row.decisionNote}</p>}</TableCell><TableCell className="p-4">{row.status.charAt(0) + row.status.slice(1).toLowerCase()}</TableCell><TableCell className="p-4"><TransferRequestActions request={row} /></TableCell></TableRow>)}
      </TableBody></Table></div>
      <div className="lg:hidden p-3 space-y-3">{rows.map(row => <article key={row.id} className="p-4 rounded-md border border-border space-y-2 text-sm">
        <Link href={`/dashboard/trips/${row.tripId}`} className="font-semibold">TJ-{row.trip.reference}</Link><p>{name(row.fromBroker)} → {name(row.toBroker)}</p><p>{row.status.charAt(0) + row.status.slice(1).toLowerCase()} · {name(row.createdBy)} · {formatTimestamp(row.createdAt)}</p><p className="break-words">{row.note || "—"}</p>{row.decisionNote && <p>{row.decisionNote}</p>}<TransferRequestActions request={row} />
      </article>)}</div>{more}
    </>}
  </div>;
}
