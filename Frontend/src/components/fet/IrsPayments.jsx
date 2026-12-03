"use client";
import { useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { useIrsPayments } from "@/hooks/fet/useIrsPayments";
import { useArchiveIrsPayment } from "@/hooks/fet/useArchiveIrsPayment";
import { useRestoreIrsPayment } from "@/hooks/fet/useRestoreIrsPayment";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import FilterTabs from "@/components/table/common/FilterTabs";
import RowActionsMenu from "@/components/table/common/RowActionsMenu";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTableQueryParams, paginationFields } from "@/hooks/common/useTableQueryParams";
import { formatMoneyExact } from "@/lib/money";
import { formatCalendarDate } from "@/lib/date";
import { cn } from "@/lib/utils";

// Its own URL key: `archived` belongs to the entries list on the same page.
const schema = {
  ...paginationFields(["createdAt"]),
  irsArchived: {
    default: "false",
    parse: (raw) => (raw === "true" ? "true" : "false"),
    resetsPage: true,
  },
};
const LIVE = "Live";
const UNDONE = "Undone";
const COLUMNS = ["Paid On", "Amount Paid", "Entries' FET", "Difference", "Reference", ""];
const CELL = "p-3 font-montserrat text-[12px] whitespace-nowrap";
const HEAD = "p-3 font-montserrat font-semibold text-[12px] text-foreground whitespace-nowrap h-auto text-left";

/** "$12.40 more" than the entries' FET — the API's figure, never adjusted. */
function differenceLabel(difference) {
  const value = Number(difference ?? 0);
  if (value === 0) return "Matches";
  return `${formatMoneyExact(Math.abs(value))} ${value > 0 ? "more" : "less"}`;
}

/**
 * IRS payment history. Undoing one archives it and unlinks its entries;
 * restoring relinks them when none has been paid elsewhere since.
 */
export default function IrsPayments() {
  const p = useTableQueryParams(schema),
    { canAccess } = usePermissions();
  const archived = p.values.irsArchived === "true";
  const query = {
    page: p.values.page,
    limit: p.values.limit,
    sortBy: p.values.sortBy,
    sortOrder: p.values.sortOrder,
    archived,
  };
  const { data, isPending, error, refetch } = useIrsPayments(query);
  const archive = useArchiveIrsPayment(),
    restore = useRestoreIrsPayment();
  const [target, setTarget] = useState(null);
  const mutation = archived ? restore : archive;
  const mayPay = canAccess(Module.FET, Action.PAY);
  const rows = data?.data ?? [];
  const meta = data?.meta;
  const isEmpty = !isPending && !error && !rows.length;
  const actions = (row) =>
    mayPay
      ? [
          archived
            ? { label: "Restore and relink entries", icon: <RotateCcw />, onSelect: () => setTarget(row) }
            : { label: "Undo and unlink entries", icon: <Undo2 />, variant: "destructive", onSelect: () => setTarget(row) },
        ]
      : null;

  return (
    <div className="flex flex-col w-full">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-border">
        <FilterTabs
          options={[LIVE, UNDONE]}
          value={archived ? UNDONE : LIVE}
          onValueChange={(label) => p.setters.setIrsArchived(label === UNDONE ? "true" : "false")}
        />
        <PageSizeSelect value={p.values.limit} onChange={p.setters.setLimit} />
      </div>

      {isPending || error || isEmpty ? (
        <TableStatus
          isLoading={isPending}
          error={error}
          isEmpty={isEmpty}
          emptyMessage={archived ? "No undone IRS payments" : "No IRS payments recorded"}
          emptyHint={archived ? undefined : "Select entries on the FET Entries tab and mark them paid to the IRS."}
          onRetry={refetch}
        />
      ) : (
        <>
          <div className="hidden lg:block w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-black/5 border-border hover:bg-black/5">
                  {COLUMNS.map((col, i) => (
                    <TableHead key={`${col}-${i}`} className={HEAD}>
                      {col}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row?.id} className="border-border">
                    <TableCell className={`${CELL} text-foreground`}>{formatCalendarDate(row?.paidAt)}</TableCell>
                    <TableCell className={`${CELL} font-bold text-foreground`}>{formatMoneyExact(row?.amount)}</TableCell>
                    <TableCell className={`${CELL} text-foreground`}>{formatMoneyExact(row?.entryFet)}</TableCell>
                    <TableCell className={cn(CELL, Number(row?.difference) === 0 ? "text-success" : "text-warning")}>
                      {differenceLabel(row?.difference)}
                    </TableCell>
                    <TableCell className={`${CELL} text-foreground`}>{row?.reference ?? "—"}</TableCell>
                    <TableCell className="p-3 w-10">{actions(row) && <RowActionsMenu items={actions(row)} />}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="lg:hidden p-3 flex flex-col gap-3">
            {rows.map((row) => (
              <div key={row?.id} className="bg-white border border-border rounded-md p-4 flex flex-col gap-2 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <span className="font-montserrat font-bold text-[13px] text-foreground">
                      {formatMoneyExact(row?.amount)}
                    </span>
                    <span className="font-montserrat text-[11px] text-muted-foreground">
                      {formatCalendarDate(row?.paidAt)} · {row?.reference ?? "No reference"}
                    </span>
                  </div>
                  {actions(row) && <RowActionsMenu items={actions(row)} />}
                </div>
                <span className="font-montserrat text-[12px] text-foreground">
                  Entries&apos; FET {formatMoneyExact(row?.entryFet)} · {differenceLabel(row?.difference)}
                </span>
              </div>
            ))}
          </div>
          <TablePagination
            totalCount={meta?.total ?? 0}
            itemLabel="IRS payments"
            page={meta?.page ?? 1}
            pageCount={meta?.totalPages ?? 1}
            onPageChange={(next) => p.goToPage(next, meta?.totalPages ?? 1)}
            onPrev={() => p.goToPage((meta?.page ?? 1) - 1, meta?.totalPages ?? 1)}
            onNext={() => p.goToPage((meta?.page ?? 1) + 1, meta?.totalPages ?? 1)}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(null)}
        title={archived ? "Restore IRS payment?" : "Undo IRS payment?"}
        description={`${formatMoneyExact(target?.amount)} paid ${formatCalendarDate(target?.paidAt)}. ${
          archived
            ? "Relinks the original entries if none has been paid elsewhere since."
            : "Archives this payment and unlinks its entries; it can be restored."
        }`}
        onConfirm={async () => {
          try {
            await mutation.mutateAsync(target?.id);
            setTarget(null);
          } catch {
            // The hook has already shown the refusal.
          }
        }}
        pending={mutation.isPending}
      />
    </div>
  );
}
