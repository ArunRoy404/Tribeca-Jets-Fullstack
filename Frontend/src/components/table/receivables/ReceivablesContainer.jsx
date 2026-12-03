"use client";

import EmailInvoiceDialog from "@/components/receivables/EmailInvoiceDialog";

import { useMemo, useState } from "react";
import { DollarSign, Download, Edit, Eye, Mail, RotateCcw, Send, Trash2 } from "lucide-react";
import CommonCard from "@/components/common/CommonCard";
import Reveal from "@/components/common/Reveal";
import BulkDeleteDialog from "@/components/common/BulkDeleteDialog";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import ComposeEmailDialog from "@/components/common/email/ComposeEmailDialog";
import AddReceivableDialog from "@/components/receivables/AddReceivableDialog";
import RecordPaymentDialog from "@/components/receivables/RecordPaymentDialog";
import ReceivablesToolbar from "./ReceivablesToolbar";
import ReceivablesCardsContainer from "./ReceivablesCardsContainer";
import ReceivablesTable from "./ReceivablesTable";
import {
  useReceivables,
  useReceivablesTableParams,
  useRemoveReceivable,
  useRestoreReceivable,
  useUpdateReceivable,
} from "@/hooks/receivables";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { toReceivableRow } from "@/lib/receivable";
import { ARCHIVE_TABS } from "@/lib/archive";
import { receivablePdfUrl } from "@/services/receivables.service";
import { useReceivablesStore } from "@/store/useReceivablesStore";

/**
 * The Receivables board, API-backed: the URL is the state, the server pages,
 * and every figure on a row — total, paid, balance, status — is computed by
 * the API from the invoice and its payments.
 *
 * Writes are gated per-person via RECEIVABLES permissions:
 * - Action.CREATE: raising, editing invoices, marking draft sent
 * - Action.PAY: recording payments
 * - Action.ARCHIVE: voiding/restoring invoices
 * - EMAIL_TEMPLATES · SEND: sending payment reminder emails
 */
export default function ReceivablesContainer({ revealDelay = 0 }) {
  const params = useReceivablesTableParams();
  const { data, isPending, error, refetch } = useReceivables(params.queryParams);

  const rows = useMemo(() => (data?.data ?? []).map(toReceivableRow), [data?.data]);
  const meta = data?.meta;
  const isArchived = params.tab === ARCHIVE_TABS.ARCHIVED;
  const isEmpty = !isPending && !error && rows.length === 0;

  const { canAccess } = usePermissions();
  const mayCreate = canAccess(Module.RECEIVABLES, Action.CREATE);
  const mayPay = canAccess(Module.RECEIVABLES, Action.PAY);
  const mayArchive = canAccess(Module.RECEIVABLES, Action.ARCHIVE);
  const maySend = canAccess(Module.EMAIL_TEMPLATES, Action.SEND);
  const [emailFor, setEmailFor] = useState(null);
  const [reminderFor, setReminderFor] = useState(null);

  const openAddModal = useReceivablesStore((s) => s.openAddModal);
  const openEditModal = useReceivablesStore((s) => s.openEditModal);
  const openPaymentModal = useReceivablesStore((s) => s.openPaymentModal);

  const [selected, setSelected] = useState(() => new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  const { mutate: updateInvoice } = useUpdateReceivable();
  const { mutate: removeInvoices } = useRemoveReceivable();
  const { mutate: restoreInvoices } = useRestoreReceivable();

  const selectedRows = useMemo(() => rows.filter((row) => selected.has(row?.id)), [rows, selected]);

  const toggleRow = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleBulkAction = () => {
    const ids = selectedRows.map((row) => row?.id).filter(Boolean);
    if (!ids.length) return;
    (isArchived ? restoreInvoices : removeInvoices)(ids, {
      onSuccess: () => {
        setBulkOpen(false);
        setSelected(new Set());
      },
    });
  };

  const openDetails = (id) => params.setInvoice(id);

  const getRowActions = (row) => {
    const view = { label: "View Details", icon: <Eye />, onSelect: () => openDetails(row?.id) };
    const download = {
      label: "Download PDF",
      icon: <Download />,
      onSelect: () => window.open(receivablePdfUrl(row?.id), "_blank", "noopener,noreferrer"),
    };
    if (isArchived) {
      return mayArchive
        ? [view, download, { label: "Restore", icon: <RotateCcw />, onSelect: () => restoreInvoices?.(row?.id) }]
        : [view, download];
    }

    const actions = [view, download];
    if (maySend && ["DRAFT", "SENT"].includes(row?.rawStatus)) {
      actions.push({ label: "Email Invoice", icon: <Mail />, onSelect: () => setEmailFor(row) });
    }
    if (mayPay && row?.rawStatus === "SENT" && row?.hasBalance) {
      actions.push({ label: "Record Payment", icon: <DollarSign />, onSelect: () => openPaymentModal?.(row?.raw) });
    }
    if (maySend && row?.rawStatus === "SENT" && row?.hasBalance) {
      actions.push({ label: "Send Reminder", icon: <Mail />, onSelect: () => setReminderFor(row) });
    }
    if (mayCreate && row?.rawStatus === "DRAFT") {
      actions.push({ label: "Mark Sent", icon: <Send />, onSelect: () => updateInvoice?.({ id: row?.id, status: "SENT" }) });
    }
    if (mayCreate) {
      actions.push({ label: "Edit", icon: <Edit />, onSelect: () => openEditModal?.(row?.raw) });
    }
    // An invoice with money against it cannot be archived; the menu does not
    // offer what the API would refuse.
    if (mayArchive && row?.paymentCount === 0) {
      actions.push("separator");
      actions.push({ label: "Archive", icon: <Trash2 />, variant: "destructive", onSelect: () => removeInvoices?.(row?.id) });
    }
    return actions;
  };

  return (
    <Reveal delay={revealDelay} className="w-full">
      <CommonCard variant="default" className="p-0 rounded-md overflow-hidden border-border w-full">
        <ReceivablesToolbar
          search={params.search}
          setSearch={params.setSearch}
          withoutTrip={params.withoutTrip}
          setWithoutTrip={params.setWithoutTrip}
          state={params.state}
          setState={params.setState}
          limit={params.limit}
          setLimit={params.setLimit}
          tab={params.tab}
          setTab={params.setTab}
          selectedCount={selected.size}
          onBulkAction={() => setBulkOpen(true)}
          onAddReceivable={() => openAddModal()}
          mayWrite={mayCreate}
          mayArchive={mayArchive}
        />

        {isPending || error || isEmpty ? (
          <TableStatus
            isLoading={isPending}
            error={error}
            isEmpty={isEmpty}
            emptyMessage={isArchived ? "Nothing archived" : "No invoices match these filters"}
            emptyHint={
              isArchived
                ? "Archived invoices appear here and can be restored."
                : params.hasFilters
                  ? "Try clearing a filter."
                  : "Raise an invoice for a trip or other charges."
            }
            onRetry={refetch}
          />
        ) : (
          <>
            <div className="relative w-full lg:hidden p-3">
              <ReceivablesCardsContainer
                items={rows}
                archived={isArchived}
                getRowActions={getRowActions}
                onSelectReceivable={openDetails}
              />
            </div>

            <ReceivablesTable
              pageItems={rows}
              getRowActions={getRowActions}
              onSelectReceivable={openDetails}
              selected={selected}
              onToggleRow={toggleRow}
              onSelectAll={() =>
                setSelected((prev) => (prev.size === rows.length ? new Set() : new Set(rows.map((row) => row?.id))))
              }
              selectable={mayArchive}
              archived={isArchived}
            />

            <div className="relative w-full">
              <TablePagination
                totalCount={meta?.total ?? 0}
                itemLabel="invoices"
                page={meta?.page ?? 1}
                pageCount={meta?.totalPages ?? 1}
                onPageChange={(next) => params.goToPage(next, meta?.totalPages ?? 1)}
                onPrev={() => params.goToPage((meta?.page ?? 1) - 1, meta?.totalPages ?? 1)}
                onNext={() => params.goToPage((meta?.page ?? 1) + 1, meta?.totalPages ?? 1)}
              />
            </div>
          </>
        )}

        <AddReceivableDialog />
        <RecordPaymentDialog />
        <EmailInvoiceDialog invoice={emailFor} onOpenChange={(open) => !open && setEmailFor(null)} />
        <ComposeEmailDialog
          open={Boolean(reminderFor)}
          onOpenChange={(open) => !open && setReminderFor(null)}
          // An invoice billed to someone other than the trip's client (a travel
          // agent, a company) is about that bill, not their trip.
          context={{
            clientId: reminderFor?.clientId,
            tripId: reminderFor?.billedElsewhere ? undefined : reminderFor?.tripId,
            invoiceId: reminderFor?.id,
          }}
          category="PAYMENT"
          defaultTemplateName="Payment Reminder"
          title="Send Payment Reminder"
          description="Email the client about this invoice. The amounts are filled in from the invoice as it stands today, and the Invoice PDF is attached."
        />

        <BulkDeleteDialog
          open={bulkOpen}
          onOpenChange={setBulkOpen}
          items={selectedRows.map((row) => ({ id: row?.id, primary: `${row?.number} · ${row?.client}`, secondary: row?.total }))}
          itemLabel="invoices"
          action={isArchived ? "restore" : "remove"}
          note={
            isArchived
              ? undefined
              : "These invoices will be archived. Any that carry recorded payments are skipped — withdraw the payments first."
          }
          onConfirm={handleBulkAction}
        />
      </CommonCard>
    </Reveal>
  );
}
