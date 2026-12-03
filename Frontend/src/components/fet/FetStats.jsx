"use client";

import SimpleStatsRow from "@/components/common/SimpleStatsRow";
import CommonCard from "@/components/common/CommonCard";
import FilterTabs from "@/components/table/common/FilterTabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFetSummary } from "@/hooks/fet/useFetSummary";
import { formatFetPeriod } from "@/lib/fet";
import { formatMoneyExact } from "@/lib/money";

const PERIODS = { month: "By Month", quarter: "By Quarter" };
const PERIOD_IDS = { "By Month": "month", "By Quarter": "quarter" };
const COLUMNS = [
  ["collected", "Collected"],
  ["pending", "Not reported"],
  ["ready", "Ready to send"],
  ["sent", "Sent"],
  ["outstanding", "Not paid to IRS"],
];

/**
 * Item 6's totals, net of corrections and counted by payment date in the
 * company's time zone — all summed by the API. The tiles are the newest
 * period the filters reach; earlier periods follow in a compact table rather
 * than a row of tiles each.
 */
export default function FetStats({ params, period, setPeriod }) {
  const { data, isPending } = useFetSummary(params);
  const buckets = data?.buckets ?? [];
  const latest = buckets[0];
  const money = (v) => (latest ? formatMoneyExact(v) : "—");

  const stats = [
    { label: "COLLECTED", value: money(latest?.collected), tone: "foreground" },
    { label: "NOT REPORTED", value: money(latest?.pending), tone: "warning" },
    { label: "READY TO SEND", value: money(latest?.ready), tone: "destructive" },
    { label: "SENT TO ACCOUNTANT", value: money(latest?.sent), tone: "success" },
    { label: "NOT PAID TO IRS", value: money(latest?.outstanding), tone: "destructive" },
  ];

  return (
    <div className="flex flex-col gap-3 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-montserrat text-[13px] text-muted-foreground">
          {latest
            ? `${formatFetPeriod(latest.period)} · by payment date`
            : isPending
              ? "Loading totals…"
              : "No FET collected for these filters"}
        </p>
        <FilterTabs
          options={Object.values(PERIODS)}
          value={PERIODS[period] ?? PERIODS.month}
          onValueChange={(label) => setPeriod?.(PERIOD_IDS[label] ?? "month")}
        />
      </div>
      <SimpleStatsRow stats={stats} gridClassName="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" />
      {buckets.length > 1 && (
        <CommonCard variant="default" className="p-0 rounded-md overflow-hidden border-border w-full">
          <div className="hidden lg:block w-full">
            <Table>
              <TableHeader>
                <TableRow className="bg-black/5 border-border hover:bg-black/5">
                  <TableHead className="p-3 font-montserrat font-semibold text-[12px] text-foreground">Period</TableHead>
                  {COLUMNS.map(([key, label]) => (
                    <TableHead key={key} className="p-3 font-montserrat font-semibold text-[12px] text-foreground text-right">
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {buckets.slice(1).map((bucket) => (
                  <TableRow key={bucket?.period} className="border-border">
                    <TableCell className="p-3 font-montserrat text-[12px] font-semibold text-foreground">
                      {formatFetPeriod(bucket?.period)}
                    </TableCell>
                    {COLUMNS.map(([key]) => (
                      <TableCell key={key} className="p-3 font-montserrat text-[12px] text-foreground text-right">
                        {formatMoneyExact(bucket?.[key])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="lg:hidden flex flex-col divide-y divide-border">
            {buckets.slice(1).map((bucket) => (
              <div key={bucket?.period} className="p-4 flex flex-col gap-2">
                <span className="font-montserrat font-bold text-[13px] text-foreground">{formatFetPeriod(bucket?.period)}</span>
                <div className="grid grid-cols-2 gap-2">
                  {COLUMNS.map(([key, label]) => (
                    <div key={key} className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-space-grotesk font-semibold text-[10px] text-muted-foreground tracking-widest uppercase">
                        {label}
                      </span>
                      <span className="font-montserrat font-semibold text-[12px] text-foreground">
                        {formatMoneyExact(bucket?.[key])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CommonCard>
      )}
    </div>
  );
}
