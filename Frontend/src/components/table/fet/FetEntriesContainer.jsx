"use client";

import { useMemo, useState } from "react";
import CommonCard from "@/components/common/CommonCard";
import Reveal from "@/components/common/Reveal";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import FetReports from "@/components/fet/FetReports";
import GenerateReportDialog from "@/components/fet/GenerateReportDialog";
import FetReportDialog from "@/components/fet/FetReportDialog";
import IrsPayments from "@/components/fet/IrsPayments";
import PayIrsDialog from "@/components/fet/PayIrsDialog";
import FetToolbar, { FET_TABS } from "./FetToolbar";
import FetEntriesTable from "./FetEntriesTable";
import FetEntryCard from "./FetEntryCard";
import { useFetEntries } from "@/hooks/fet/useFetEntries";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { toFetRow } from "@/lib/fet";

/**
 * The FET ledger, API-backed: the URL is the state and the server pages,
 * filters by computed stage and sums every figure. The checkbox column feeds
 * "Mark paid to IRS" and is rendered only for FET · PAY; B12b's report and
 * "Send to accountant" will hang off the same selection.
 */
export default function FetEntriesContainer({ p }) {
  const { canAccess } = usePermissions();
  const canNames = canAccess(Module.CLIENTS, Action.VIEW);
  const canOpenTrips = canAccess(Module.TRIPS, Action.VIEW);
  const isReports = p.view === "reports";
  const canExport = canAccess(Module.FET, Action.EXPORT);
  const isIrs = p.view === "irs";
  const isArchived = p.archived === "true";
  const canPay = canAccess(Module.FET, Action.PAY) && !isArchived;
  const tab = isReports
    ? FET_TABS.REPORTS
    : isIrs
      ? FET_TABS.IRS
      : isArchived
        ? FET_TABS.ARCHIVED
        : FET_TABS.ENTRIES;

  const { data, isPending, error, refetch } = useFetEntries(p.queryParams, {
    enabled: !isIrs && !isReports,
  });
  const rows = useMemo(() => (data?.data ?? []).map(toFetRow), [data?.data]);
  const meta = data?.meta;
  const isEmpty = !isPending && !error && rows.length === 0;

  // A selection belongs to the page it was made on; any filter change clears it.
  const queryKey = JSON.stringify(p.queryParams);
  const [selection, setSelection] = useState({ key: queryKey, ids: new Set() });
  const selected = selection.key === queryKey ? selection.ids : new Set();
  const setSelected = (update) =>
    setSelection((prev) => ({
      key: queryKey,
      ids: update(prev.key === queryKey ? prev.ids : new Set()),
    }));
  const [payOpen, setPayOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const reportId = p.report || null;
  const setReportId = (value) => p.setReport(value ?? "");

  const toggleRow = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const selectableRows = rows.map((row) => ({
    ...row,
    selectable:
      (canPay && row.payable) ||
      (canExport && !isArchived && !row.exempt && !row.reported),
  }));
  const payable = selectableRows
    .filter((row) => row.selectable)
    .map((row) => row.id);
  const selectAll = () =>
    setSelected((prev) =>
      payable.every((id) => prev.has(id)) ? new Set() : new Set(payable),
    );

  const setTab = (label) => {
    if (label === FET_TABS.REPORTS) p.setView("reports");
    else if (label === FET_TABS.IRS) p.setView("irs");
    else {
      p.setView("entries");
      p.setArchived(label === FET_TABS.ARCHIVED ? "true" : "");
    }
  };

  return (
    <Reveal className="w-full">
      <CommonCard
        variant="default"
        className="p-0 rounded-md overflow-hidden border-border w-full"
      >
        <FetToolbar
          p={p}
          tab={tab}
          setTab={setTab}
          canNames={canNames}
          canExport={canExport && !isArchived}
          onGenerate={() => setGenerateOpen(true)}
          canPay={
            canPay && rows.some((row) => selected.has(row.id) && row.payable)
          }
          selectedCount={selected.size}
          onPay={() => setPayOpen(true)}
        />

        {isReports ? (
          <FetReports onOpen={setReportId} />
        ) : isIrs ? (
          <IrsPayments />
        ) : isPending || error || isEmpty ? (
          <TableStatus
            isLoading={isPending}
            error={error}
            isEmpty={isEmpty}
            emptyMessage={
              isArchived
                ? "Nothing archived"
                : "No FET entries match these filters"
            }
            emptyHint={
              isArchived
                ? "An entry is archived when its client payment is withdrawn, and comes back when the payment is restored."
                : "An entry is written for every client payment on an invoice that carries FET."
            }
            onRetry={refetch}
          />
        ) : (
          <>
            <div className="relative w-full lg:hidden p-3 flex flex-col gap-3">
              {selectableRows.map((row) => (
                <FetEntryCard
                  key={row.id}
                  row={row}
                  canNames={canNames}
                  selectable={canPay || (canExport && !isArchived)}
                  selected={selected.has(row.id)}
                  onToggle={toggleRow}
                  onOpen={p.setEntry}
                />
              ))}
            </div>
            <FetEntriesTable
              rows={selectableRows}
              canNames={canNames}
              canOpenTrips={canOpenTrips}
              selectable={canPay || (canExport && !isArchived)}
              selected={selected}
              onToggleRow={toggleRow}
              onSelectAll={selectAll}
              onOpen={p.setEntry}
            />
            <TablePagination
              totalCount={meta?.total ?? 0}
              itemLabel="entries"
              page={meta?.page ?? 1}
              pageCount={meta?.totalPages ?? 1}
              onPageChange={(next) => p.goToPage(next, meta?.totalPages ?? 1)}
              onPrev={() =>
                p.goToPage((meta?.page ?? 1) - 1, meta?.totalPages ?? 1)
              }
              onNext={() =>
                p.goToPage((meta?.page ?? 1) + 1, meta?.totalPages ?? 1)
              }
            />
          </>
        )}

        {canExport && (
          <GenerateReportDialog
            open={generateOpen}
            onOpenChange={setGenerateOpen}
            entryIds={[...selected]}
            onGenerated={(report) => {
              setGenerateOpen(false);
              setReportId(report.id);
            }}
          />
        )}
        <FetReportDialog id={reportId} onClose={() => setReportId(null)} />
        {canPay && (
          <PayIrsDialog
            open={payOpen}
            onOpenChange={setPayOpen}
            entryIds={rows
              .filter((row) => selected.has(row.id) && row.payable)
              .map((row) => row.id)}
            onPaid={() => {
              setPayOpen(false);
              setSelected(() => new Set());
            }}
          />
        )}
      </CommonCard>
    </Reveal>
  );
}
