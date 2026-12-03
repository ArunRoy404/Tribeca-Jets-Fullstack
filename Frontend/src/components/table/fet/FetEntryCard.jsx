"use client";

import StatusBadge from "@/components/common/StatusBadge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

function Field({ label, value, valueClassName = "text-foreground" }) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <span className="font-space-grotesk font-semibold text-[10px] text-muted-foreground tracking-widest uppercase">
        {label}
      </span>
      <span
        className={cn(
          "font-montserrat font-semibold text-[12px] truncate",
          valueClassName,
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** One FET entry below `lg` — the same data and selection as the table row. */
export default function FetEntryCard({
  row,
  canNames,
  selectable,
  selected,
  onToggle,
  onOpen,
}) {
  return (
    <div
      onClick={() => onOpen?.(row?.id)}
      className="bg-white border border-border rounded-md p-4 flex flex-col gap-3 shadow-card cursor-pointer hover:border-purple/40 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3 min-w-0">
          {selectable && (row?.selectable ?? row?.payable) && (
            <span onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={selected}
                onCheckedChange={() => onToggle?.(row.id)}
                aria-label={`Select ${row.invoiceNumber}`}
              />
            </span>
          )}
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-montserrat font-bold text-[13px] text-foreground truncate">
              {canNames && row?.client ? row.client : row?.invoiceNumber}
            </span>
            <span className="font-montserrat font-semibold text-[11px] text-purple">
              {canNames && row?.client ? `${row?.invoiceNumber} · ` : ""}
              {row?.tripReference} · {row?.route}
            </span>
          </div>
        </div>
        <StatusBadge status={row?.stage} bordered />
      </div>

      <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border">
        <Field label="Net FET" value={row?.netFet} />
        <Field label="Due" value={row?.dueDate} />
        <Field label="Paid On" value={row?.paidAt} />
        <Field
          label="IRS"
          value={row?.paidToIrs ? "Paid" : "Not paid"}
          valueClassName={
            row?.paidToIrs ? "text-success" : "text-muted-foreground"
          }
        />
      </div>
    </div>
  );
}
