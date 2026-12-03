"use client";

import Link from "next/link";
import StatusBadge from "@/components/common/StatusBadge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const CELL = "p-3 font-montserrat text-[12px] whitespace-nowrap";
const HEAD =
  "p-3 font-montserrat font-semibold text-[12px] text-foreground whitespace-nowrap h-auto text-left";

/** The ledger's rows at `lg` and up; `FetEntryCard` shows the same below. */
export default function FetEntriesTable({
  rows,
  canNames,
  canOpenTrips,
  selectable,
  selected,
  onToggleRow,
  onSelectAll,
  onOpen,
}) {
  const payable = rows.filter((row) => row?.selectable ?? row?.payable);
  return (
    <div className="relative w-full overflow-x-auto hidden lg:block">
      <Table>
        <TableHeader>
          <TableRow className="bg-black/5 border-border hover:bg-black/5">
            {selectable && (
              <TableHead className="w-10 p-3">
                <Checkbox
                  checked={
                    payable.length > 0 &&
                    payable.every((row) => selected.has(row.id))
                  }
                  onCheckedChange={onSelectAll}
                  aria-label="Select every unpaid entry on this page"
                />
              </TableHead>
            )}
            <TableHead className={HEAD}>Invoice</TableHead>
            <TableHead className={HEAD}>Trip</TableHead>
            {canNames && (
              <TableHead className={HEAD}>Client / Broker</TableHead>
            )}
            <TableHead className={HEAD}>Paid On</TableHead>
            <TableHead className={HEAD}>Payment</TableHead>
            <TableHead className={HEAD}>Net FET</TableHead>
            <TableHead className={HEAD}>Due</TableHead>
            <TableHead className={HEAD}>Stage</TableHead>
            <TableHead className={HEAD}>IRS</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row?.id}
              className="border-border cursor-pointer hover:bg-purple/5 transition-colors"
              onClick={() => onOpen?.(row?.id)}
            >
              {selectable && (
                <TableCell
                  className="p-3 w-10"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(row?.selectable ?? row?.payable) && (
                    <Checkbox
                      checked={selected.has(row.id)}
                      onCheckedChange={() => onToggleRow?.(row.id)}
                      aria-label={`Select ${row.invoiceNumber}`}
                    />
                  )}
                </TableCell>
              )}
              <TableCell className={`${CELL} font-semibold text-info`}>
                {row?.invoiceNumber}
              </TableCell>
              <TableCell
                className={CELL}
                onClick={(e) =>
                  row?.tripId && canOpenTrips && e.stopPropagation()
                }
              >
                <div className="flex flex-col gap-0.5">
                  {row?.tripId && canOpenTrips ? (
                    <Link
                      href={`/dashboard/trips/${row.tripId}`}
                      className="font-semibold text-purple hover:underline"
                    >
                      {row?.tripReference}
                    </Link>
                  ) : (
                    <span className="font-semibold text-foreground">
                      {row?.tripReference}
                    </span>
                  )}
                  <span className="text-[11px] text-muted-foreground">
                    {row?.route} · {row?.tripDate}
                  </span>
                </div>
              </TableCell>
              {canNames && (
                <TableCell className={CELL}>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-foreground">
                      {row?.client ?? "—"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {row?.broker ?? "No broker"}
                    </span>
                  </div>
                </TableCell>
              )}
              <TableCell className={`${CELL} text-foreground`}>
                {row?.paidAt}
              </TableCell>
              <TableCell className={`${CELL} text-foreground`}>
                {row?.payment}
              </TableCell>
              <TableCell className={`${CELL} font-bold text-foreground`}>
                {row?.netFet}
              </TableCell>
              <TableCell className={`${CELL} text-foreground`}>
                {row?.dueDate}
              </TableCell>
              <TableCell className={CELL}>
                <StatusBadge status={row?.stage} bordered />
              </TableCell>
              <TableCell className={CELL}>
                {row?.paidToIrs ? (
                  <StatusBadge status="Paid to IRS" bordered />
                ) : (
                  <span className="text-muted-foreground">Not paid</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
