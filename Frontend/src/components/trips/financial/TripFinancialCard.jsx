"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import DetailCard from "@/components/trips/DetailCard";
import StatusBadge from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import AddReceivableDialog from "@/components/receivables/AddReceivableDialog";
import RecordPaymentDialog from "@/components/receivables/RecordPaymentDialog";
import AddOperatorPaymentDialog from "@/components/operator-payments/AddOperatorPaymentDialog";
import RecordOperatorPaymentDialog from "@/components/operator-payments/RecordOperatorPaymentDialog";
import { useCommissions } from "@/hooks/commissions";
import { useReceivables } from "@/hooks/receivables";
import { useOperatorPayables } from "@/hooks/operator-payments";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";
import { toCommissionRow } from "@/lib/commission";
import { toReceivableRow } from "@/lib/receivable";
import { toPayableRow } from "@/lib/operatorPayment";
import { useReceivablesStore } from "@/store/useReceivablesStore";
import { useOperatorPaymentsStore } from "@/store/useOperatorPaymentsStore";
import { cn } from "@/lib/utils";
import LeadOriginDialog from "@/components/commissions/rates/LeadOriginDialog";
import CommissionHistoryList from "@/components/commissions/rates/CommissionHistoryList";
import { formatLeadOrigin, formatPercent } from "@/lib/commissionRates";

function StatBox({ label, value, tone = "foreground", highlight }) {
  return (
    <div className={cn("flex flex-col gap-0.5 sm:gap-1 rounded-sm border border-border p-2.5 sm:p-3 min-w-0", highlight && "bg-success/10")}>
      <p className="font-montserrat text-[10px] sm:text-[12px] text-muted-foreground truncate">{label}</p>
      <p
        className={cn(
          "font-montserrat font-bold text-[14px] sm:text-[18px] truncate",
          tone === "success" ? "text-success" : tone === "destructive" ? "text-destructive" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function Line({ children }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border px-3 py-2 font-montserrat text-[12px]">
      {children}
    </li>
  );
}

/**
 * The trip's money, every figure the server's. This card used to derive the
 * operator cost as profit × 3.2 and a commission as 15% of profit — numbers
 * nobody entered, printed as if they were the books.
 *
 * Client paid and balance come from Receivables (#16): the API sums this
 * trip's sent invoices and their live payments, and each invoice is listed
 * with the figures it computed. The operator's bills come from Operator
 * Payments (#17) the same way. Commissions are listed the same way — not
 * summed here, because a total of estimates and settled figures is a number
 * nobody agreed. Operator cost, profit and margin are dashes for a role
 * without VIEW_MONEY; the billing is a dash for a role that may not read
 * receivables.
 */
export default function TripFinancialCard({ trip }) {
  const f = trip?.financial ?? {};
  const billing = trip?.clientBilling ?? {};
  const { canAccess } = usePermissions();

  const mayViewMoney = canAccess(Module.TRIPS, Action.VIEW_MONEY);
  const mayViewCommissions = canAccess(Module.COMMISSIONS, Action.VIEW);
  const maySetRates = canAccess(Module.COMMISSIONS, Action.EDIT);
  const [originOpen, setOriginOpen] = useState(false);
  const { data } = useCommissions({ tripId: trip?.id, limit: 20 }, { enabled: Boolean(trip?.id) && mayViewCommissions });
  const commissions = (data?.data ?? []).map(toCommissionRow);

  const mayViewReceivables = canAccess(Module.RECEIVABLES, Action.VIEW);
  const mayInvoice = canAccess(Module.RECEIVABLES, Action.CREATE) && !trip?.isArchived;
  const { data: invoiceData } = useReceivables(
    { tripId: trip?.id, limit: 20 },
    { enabled: Boolean(trip?.id) && mayViewReceivables },
  );
  const invoices = (invoiceData?.data ?? []).map(toReceivableRow);
  const openAddModal = useReceivablesStore((s) => s.openAddModal);
  const openPaymentModal = useReceivablesStore((s) => s.openPaymentModal);

  const opBilling = trip?.operatorBilling ?? {};
  const mayViewBills = canAccess(Module.OPERATOR_PAYMENTS, Action.VIEW);
  const mayRecordBills = canAccess(Module.OPERATOR_PAYMENTS, Action.CREATE) && !trip?.isArchived;
  const { data: billData } = useOperatorPayables(
    { tripId: trip?.id, limit: 20 },
    { enabled: Boolean(trip?.id) && mayViewBills },
  );
  const bills = (billData?.data ?? []).map(toPayableRow);
  const openBillModal = useOperatorPaymentsStore((s) => s.openAddModal);
  const openOperatorPayment = useOperatorPaymentsStore((s) => s.openPaymentModal);

  return (
    <DetailCard title="Financial Summary" description="Computed by the server from the price, FET, the operator's cost and the invoices.">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <StatBox label="Client Total" value={f.total} />
        <StatBox label="Client Paid" value={billing.paid ?? "—"} tone="success" />
        <StatBox label="Client Balance" value={billing.balance ?? "—"} tone={billing.rawState === "OVERDUE" ? "destructive" : "foreground"} />
        <StatBox label="Operator Cost" value={mayViewMoney ? f.operatorCost : "—"} />
        <StatBox label="Gross Profit" value={mayViewMoney ? f.grossProfit : "—"} tone="success" highlight={mayViewMoney} />
        {canAccess(Module.EXPENSES, Action.VIEW) && <StatBox label="Expenses (included)" value={f.expensesIncluded === "—" ? "—" : `−${f.expensesIncluded}`} />}
        <StatBox label="Profit after expenses" value={mayViewMoney ? f.profit : "—"} />
        <StatBox label="Margin" value={mayViewMoney ? f.margin : "—"} />
        <StatBox label="FET" value={f.fet} />
        <StatBox label="Commissions" value={mayViewMoney && f.commissions !== "—" ? `−${f.commissions}` : "—"} />
        <StatBox label="Tribeca net profit" value={mayViewMoney ? f.netProfit : "—"} tone="success" highlight={mayViewMoney} />
      </div>

      {mayViewMoney && (
        <div className="flex flex-wrap items-center gap-2 font-montserrat text-[12px]">
          <span className="text-muted-foreground">Lead origin:</span>
          <span className="font-semibold text-foreground">{formatLeadOrigin(trip?.leadOrigin)}</span>
          {maySetRates && !trip?.isArchived && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setOriginOpen(true)}>
              <Pencil className="size-3.5" />
              Change
            </Button>
          )}
        </div>
      )}

      {f.creditApplied > 0 && <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <StatBox label="Credit applied (before FET)" value={`−${f.creditBeforeFet}`} />
        <StatBox label="Credit applied (after FET)" value={`−${f.creditAfterFet}`} />
        <StatBox label={`FET on ${f.taxableBase}`} value={f.fet} />
        <StatBox label="Amount due" value={f.amountDue} />
      </div>}
      {mayViewReceivables && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-montserrat font-semibold text-[13px] text-foreground">
              Client invoices{billing.known ? ` · ${billing.state}` : ""}
            </p>
            {mayInvoice && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openAddModal({ tripId: trip?.id })}>
                <Plus className="size-3.5" />
                Raise invoice
              </Button>
            )}
          </div>
          {invoices.length === 0 ? (
            <p className="font-montserrat text-[12px] text-muted-foreground">No invoices raised on this trip yet.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {invoices.map((row) => (
                <Line key={row.id}>
                  <span className="min-w-0 truncate">
                    <Link href={`/dashboard/invoices?invoice=${row.id}`} className="font-semibold text-purple hover:underline">
                      {row.number}
                    </Link>{" "}
                    · {row.client} · due {row.due}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-bold text-foreground">{row.total}</span>
                    <span className="text-muted-foreground">balance {row.balance}</span>
                    <StatusBadge status={row.state} />
                    {mayInvoice && row.rawStatus === "SENT" && row.hasBalance && (
                      <Button size="sm" variant="outline" onClick={() => openPaymentModal(row.raw)}>
                        Record payment
                      </Button>
                    )}
                  </span>
                </Line>
              ))}
            </ul>
          )}
        </div>
      )}

      {mayViewBills && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-montserrat font-semibold text-[13px] text-foreground">
              Operator bills
              {opBilling.known ? ` · ${opBilling.state}` : ""}
              {opBilling.known && opBilling.owed !== "—" ? ` · paid ${opBilling.paid} of ${opBilling.owed}` : ""}
            </p>
            {mayRecordBills && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openBillModal({ tripId: trip?.id })}>
                <Plus className="size-3.5" />
                Record operator bill
              </Button>
            )}
          </div>
          {bills.length === 0 ? (
            <p className="font-montserrat text-[12px] text-muted-foreground">No operator bills recorded on this trip yet.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {bills.map((row) => (
                <Line key={row.id}>
                  <span className="min-w-0 truncate">
                    <Link href={`/dashboard/operator-payments?bill=${row.id}`} className="font-semibold text-purple hover:underline">
                      {row.number}
                    </Link>{" "}
                    · {row.operator} · due {row.due}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-bold text-foreground">{row.total}</span>
                    <span className="text-muted-foreground">balance {row.balance}</span>
                    <StatusBadge status={row.state} />
                    {mayRecordBills && row.rawStatus === "OPEN" && row.hasBalance && (
                      <Button size="sm" variant="outline" onClick={() => openOperatorPayment(row.raw)}>
                        Pay
                      </Button>
                    )}
                  </span>
                </Line>
              ))}
            </ul>
          )}
        </div>
      )}

      {mayViewCommissions && commissions.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {commissions.map((row) => (
            <Line key={row.id}>
              <span className="min-w-0 truncate">
                <Link href={`/dashboard/commissions?commission=${row.id}`} className="font-semibold text-purple hover:underline">
                  {row.reference}
                </Link>{" "}
                · {row.recipient} · {row.structure}
                {row.raw?.managementFeePercent != null && (
                  <span className="text-muted-foreground">
                    {" "}· fee {formatPercent(row.raw.managementFeePercent)} kept {row.managementFee}
                  </span>
                )}
                {row.raw?.leadOrigin && <span className="text-muted-foreground"> · {formatLeadOrigin(row.raw.leadOrigin)}</span>}
                {row.raw?.overridden && <span className="text-muted-foreground"> · overridden</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-bold text-foreground">{row.amount}</span>
                <StatusBadge status={row.status} />
              </span>
            </Line>
          ))}
        </ul>
      )}

      {maySetRates && (
        <div className="flex flex-col gap-2">
          <p className="font-montserrat font-semibold text-[13px] text-foreground">Commission history</p>
          <CommissionHistoryList filters={{ tripId: trip?.id }} limit={5} emptyMessage="No rate overrides or lead-origin changes on this booking" />
        </div>
      )}
      {maySetRates && (
        <LeadOriginDialog open={originOpen} onOpenChange={setOriginOpen} tripId={trip?.id} leadOrigin={trip?.leadOrigin ?? null} />
      )}

      {mayInvoice && (
        <>
          <AddReceivableDialog />
          <RecordPaymentDialog />
        </>
      )}
      {mayRecordBills && (
        <>
          <AddOperatorPaymentDialog />
          <RecordOperatorPaymentDialog />
        </>
      )}
    </DetailCard>
  );
}
