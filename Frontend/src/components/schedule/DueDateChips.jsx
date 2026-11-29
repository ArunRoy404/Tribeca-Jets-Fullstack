"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

/** Money in is the success tone, money out the warning tone — both theme tokens. */
const TONES = {
  client: { chip: "bg-success/10 border-success/30", accent: "bg-success", text: "text-success" },
  operator: { chip: "bg-warning/10 border-warning/30", accent: "bg-warning", text: "text-warning" },
};

/**
 * A day's invoice and operator bill due dates, as all-day chips that open the
 * invoice or the bill. `compact` is the month cell: one count per kind, which
 * opens the day (`onOpenDay`) where the full chips are listed.
 */
export default function DueDateChips({ items, compact = false, onOpenDay, className }) {
  if (!items?.length) return null;

  if (compact) {
    const counts = items.reduce((acc, item) => ({ ...acc, [item.tone]: (acc[item.tone] ?? 0) + 1 }), {});
    return (
      <div className={cn("flex items-center gap-1 shrink-0", className)}>
        {Object.entries(counts).map(([tone, count]) => {
          const label = `${count} ${tone === "client" ? "client payment" : "operator bill"}${count > 1 ? "s" : ""} due`;
          return (
            <button
              key={tone}
              type="button"
              title={label}
              aria-label={label}
              onClick={(e) => {
                e.stopPropagation();
                onOpenDay?.();
              }}
              className={cn(
                "flex items-center gap-0.5 rounded-full border px-1.5 font-montserrat font-bold text-[9px] leading-4 cursor-pointer",
                TONES[tone]?.chip,
                TONES[tone]?.text,
              )}
            >
              <span className={cn("size-1.5 rounded-full", TONES[tone]?.accent)} />
              {count}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-1 w-full", className)}>
      {items.map((item) => (
        <Link
          key={`${item.kind}-${item.id}`}
          href={item.href}
          title={`${item.label} · ${item.number} · ${item.name} · ${item.balance}`}
          className={cn(
            "relative flex flex-col gap-px rounded-sm border pl-3 pr-2 py-1 w-full overflow-hidden hover:opacity-80 transition-opacity",
            TONES[item.tone]?.chip,
          )}
        >
          <span className={cn("absolute inset-y-0 left-0 w-1", TONES[item.tone]?.accent)} />
          <span className={cn("font-montserrat font-bold text-[10px] truncate", TONES[item.tone]?.text)}>
            {item.label} · {item.balance}
          </span>
          <span className="font-montserrat font-medium text-[10px] text-foreground truncate">
            {item.number} · {item.name}
            {item.tripReference && <span className="text-muted-foreground"> · {item.tripReference}</span>}
          </span>
        </Link>
      ))}
    </div>
  );
}
