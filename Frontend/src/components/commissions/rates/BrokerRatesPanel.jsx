"use client";

import { useState } from "react";
import { Percent } from "lucide-react";
import SectionCard from "@/components/common/SectionCard";
import TableStatus from "@/components/table/common/TableStatus";
import { Button } from "@/components/ui/button";
import { useBrokerRates } from "@/hooks/commissions";
import { formatCalendarDate } from "@/lib/date";
import { formatPercent } from "@/lib/commissionRates";
import ChangeRatesDialog from "./ChangeRatesDialog";
import CommissionHistoryList from "./CommissionHistoryList";

/** The three rate figures, side by side. */
export function RateFigures({ rate }) {
  const items = [
    ["Broker-generated leads", rate?.ownLeadPercent],
    ["Tribeca-generated leads", rate?.tribecaLeadPercent],
    ["Management fee", rate?.managementFeePercent],
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 w-full">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-0.5 rounded-sm border border-border p-2.5 sm:p-3 min-w-0">
          <p className="font-montserrat text-[11px] sm:text-[12px] text-muted-foreground truncate">{label}</p>
          <p className="font-montserrat font-bold text-[16px] sm:text-[18px] text-foreground">
            {label === "Management fee" && Number(value) === 0 ? "Waived" : formatPercent(value)}
          </p>
        </div>
      ))}
    </div>
  );
}

/**
 * A broker's commission rates on their profile (B14a, A1 / A2), for holders of
 * Commissions · Set rates & overrides: the rates in force today, changes
 * scheduled after today, "Change rates", and the history filtered to them.
 */
export default function BrokerRatesPanel({ brokerId }) {
  const [open, setOpen] = useState(false);
  const { data, isPending, error, refetch } = useBrokerRates(brokerId);
  const current = data?.current ?? null;
  const scheduled = data?.scheduled ?? [];

  return (
    <SectionCard
      title="Commission"
      action={
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setOpen(true)}>
          <Percent className="size-3.5" />
          Change rates
        </Button>
      }
    >
      {isPending || error ? (
        <TableStatus isLoading={isPending} error={error} onRetry={refetch} />
      ) : (
        <>
          <div className="flex flex-col gap-2 w-full">
            <p className="font-montserrat font-semibold text-[13px] text-foreground">
              In force today{current ? ` · since ${formatCalendarDate(current.effectiveFrom)}` : ""}
            </p>
            {current ? (
              <RateFigures rate={current} />
            ) : (
              <p className="font-montserrat text-[12px] text-muted-foreground">
                No rates on file. Bookings for this broker raise no automatic commission until rates are set.
              </p>
            )}
          </div>

          {scheduled.length > 0 && (
            <div className="flex flex-col gap-2 w-full">
              <p className="font-montserrat font-semibold text-[13px] text-foreground">Scheduled</p>
              <ul className="flex flex-col gap-1.5">
                {scheduled.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border px-3 py-2 font-montserrat text-[12px]">
                    <span className="font-semibold text-foreground">
                      From {formatCalendarDate(row.effectiveFrom)}
                      {row.superseded && <span className="font-normal text-muted-foreground"> · replaced by a later change</span>}
                    </span>
                    <span className="text-muted-foreground">
                      Own {formatPercent(row.ownLeadPercent)} · Tribeca {formatPercent(row.tribecaLeadPercent)} · Fee {formatPercent(row.managementFeePercent)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-2 w-full">
            <p className="font-montserrat font-semibold text-[13px] text-foreground">History</p>
            <CommissionHistoryList filters={{ brokerId }} emptyMessage="No rate changes or overrides for this broker yet" />
          </div>
        </>
      )}
      <ChangeRatesDialog open={open} onOpenChange={setOpen} brokerId={brokerId} current={current} />
    </SectionCard>
  );
}
