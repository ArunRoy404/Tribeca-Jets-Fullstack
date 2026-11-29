"use client";

import { cn } from "@/lib/utils";

const DOT = {
  info: "bg-info ring-info/15",
  destructive: "bg-destructive ring-destructive/15",
};

/**
 * One notice, in the bell and on the full list. Unread ones carry a dot and a
 * tint; opening one marks it read and goes to the page it is about.
 */
export default function NotificationItem({ item, onOpen, className }) {
  return (
    <button
      type="button"
      onClick={() => onOpen?.(item)}
      className={cn(
        "flex items-start gap-3 p-3.5 text-left w-full transition-colors cursor-pointer group",
        item?.unread ? "bg-purple/5 hover:bg-purple/10" : "hover:bg-secondary/50",
        className,
      )}
    >
      <div
        className={cn(
          "size-2 rounded-full shrink-0 mt-1.5 ring-4",
          item?.unread ? DOT[item?.tone] ?? DOT.info : "bg-border ring-transparent",
        )}
      />
      <div className="flex flex-1 flex-col gap-1 min-w-0">
        <div className="flex items-center justify-between gap-2 w-full">
          <p
            className={cn(
              "font-montserrat text-[13px] text-foreground truncate group-hover:text-purple transition-colors",
              item?.unread ? "font-semibold" : "font-medium",
            )}
          >
            {item?.title}
          </p>
          <span className="font-montserrat text-[10px] text-muted-foreground shrink-0" title={item?.at}>
            {item?.when}
          </span>
        </div>
        {item?.body && <p className="font-montserrat text-[12px] text-muted-foreground line-clamp-2">{item.body}</p>}
        <span className="font-montserrat font-medium text-[10px] text-muted-foreground uppercase tracking-wide">
          {item?.kindLabel}
        </span>
      </div>
    </button>
  );
}
