"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import FilterTabs from "@/components/table/common/FilterTabs";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useTableQueryParams,
  paginationFields,
} from "@/hooks/common/useTableQueryParams";
import { useFetReports, useFetReportAction } from "@/hooks/fet/useFetReports";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import { formatTimestamp } from "@/lib/archive";
import { formatMoneyExact } from "@/lib/money";
import { formatEmailStatus } from "@/lib/email";
const schema = {
  ...paginationFields(["createdAt"]),
  reportsArchived: {
    default: "false",
    parse: (v) => (v === "true" ? "true" : "false"),
    resetsPage: true,
  },
};
export default function FetReports({ onOpen }) {
  const p = useTableQueryParams(schema),
    archived = p.values.reportsArchived === "true";
  const { data, isPending, error, refetch } = useFetReports({
    page: p.values.page,
    limit: p.values.limit,
    sortBy: "createdAt",
    sortOrder: "desc",
    archived,
  });
  const archive = useFetReportAction("archiveReport"),
    restore = useFetReportAction("restoreReport");
  const [target, setTarget] = useState(null);
  const { canAccess } = usePermissions();
  const rows = data?.data ?? [],
    meta = data?.meta;
  const fields = (r) => [
    r.number,
    formatTimestamp(r.createdAt),
    r.period,
    formatMoneyExact(r.fetTotal),
    r.entryCount,
    [r.createdBy?.firstName, r.createdBy?.lastName].filter(Boolean).join(" ") ||
      "—",
    r.sends[0]?.toEmail ?? "—",
    r.sends.length ? formatEmailStatus(r.sends[0].status) : "Not sent",
  ];
  const labels = [
    "Report",
    "Generated",
    "Period",
    "FET total",
    "Entries",
    "Created by",
    "Recipient",
    "Delivery",
  ];
  const actions = (r) => (
    <div className="flex gap-2">
      <Button size="sm" variant="outline" onClick={() => onOpen(r.id)}>
        Open / PDF / Resend
      </Button>
      {canAccess(Module.FET, Action.EXPORT) &&
        !r.sentAt &&
        !r.sends.some((s) => ["QUEUED", "SENT"].includes(s.status)) && (
          <Button size="sm" variant="outline" onClick={() => setTarget(r)}>
            {archived ? "Restore" : "Archive"}
          </Button>
        )}
    </div>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <FilterTabs
          options={["Live reports", "Archived reports"]}
          value={archived ? "Archived reports" : "Live reports"}
          onValueChange={(v) =>
            p.setters.setReportsArchived(
              v === "Archived reports" ? "true" : "false",
            )
          }
        />
        <PageSizeSelect value={p.values.limit} onChange={p.setters.setLimit} />
      </div>
      {isPending || error || !rows.length ? (
        <TableStatus
          isLoading={isPending}
          error={error}
          isEmpty={!rows.length}
          emptyMessage="No reports"
          onRetry={refetch}
        />
      ) : (
        <>
          <div className="lg:hidden flex flex-col gap-3 p-3">
            {rows.map((r) => (
              <div
                key={r.id}
                className="border rounded-md p-4 flex flex-col gap-3"
              >
                <dl className="grid grid-cols-2 gap-3">
                  {fields(r).map((v, i) => (
                    <div key={labels[i]}>
                      <dt className="text-xs text-muted-foreground">
                        {labels[i]}
                      </dt>
                      <dd className="text-sm break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
                {actions(r)}
              </div>
            ))}
          </div>
          <div className="hidden lg:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {[...labels, "Actions"].map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    {fields(r).map((v, i) => (
                      <TableCell key={labels[i]}>{v}</TableCell>
                    ))}
                    <TableCell>{actions(r)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            totalCount={meta?.total ?? 0}
            itemLabel="reports"
            page={meta?.page ?? 1}
            pageCount={meta?.totalPages ?? 1}
            onPageChange={(n) => p.goToPage(n, meta.totalPages)}
            onPrev={() => p.goToPage(meta.page - 1, meta.totalPages)}
            onNext={() => p.goToPage(meta.page + 1, meta.totalPages)}
          />
        </>
      )}
      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(v) => !v && setTarget(null)}
        title={archived ? "Restore report?" : "Archive report?"}
        description="The snapshot and send history are preserved."
        confirmLabel={archived ? "Restore" : "Archive"}
        onConfirm={() =>
          (archived ? restore : archive).mutate(target.id, {
            onSuccess: () => setTarget(null),
          })
        }
      />
    </>
  );
}
