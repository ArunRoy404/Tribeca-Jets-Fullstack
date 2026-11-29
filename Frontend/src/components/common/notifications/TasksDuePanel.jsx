"use client";

import { ArrowRight, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The bell's "Tasks due" tab: your tasks due today or overdue (Tasks Board,
 * #20). It was the whole bell until notifications arrived (Feedback B7), and
 * is kept exactly as it was.
 */
export default function TasksDuePanel({ tasks, isPending, onSelectTask, onViewAll, onOpenBoard }) {
  const handleSelectTask = onSelectTask;
  const handleViewAll = onViewAll;
  const handleOpenBoard = onOpenBoard;
  return (
    <>
          {isPending && (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <Loader2 className="size-5 animate-spin text-purple" />
              <p className="text-[12px] font-montserrat text-muted-foreground">Checking tasks due…</p>
            </div>
          )}

          {!isPending && tasks.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center gap-2.5">
              <div className="flex items-center justify-center size-10 rounded-full bg-success/10 text-success">
                <CheckCircle2 className="size-5" />
              </div>
              <div>
                <p className="font-montserrat font-semibold text-[14px] text-foreground">All caught up</p>
                <p className="font-montserrat text-[12px] text-muted-foreground mt-0.5">
                  You have no tasks due today or overdue.
                </p>
              </div>
            </div>
          )}

          {!isPending && tasks.length > 0 && (
            <div className="flex flex-col divide-y divide-border/60 max-h-[360px] overflow-y-auto">
              {tasks.map((task) => {
                const isOverdue = task.attention === "OVERDUE";
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => handleSelectTask(task.id)}
                    className="flex items-start gap-3 p-3.5 text-left hover:bg-secondary/50 transition-colors cursor-pointer group w-full"
                  >
                    <div
                      className={cn(
                        "size-2 rounded-full shrink-0 mt-1.5",
                        isOverdue
                          ? "bg-destructive ring-4 ring-destructive/15"
                          : "bg-warning ring-4 ring-warning/15",
                      )}
                    />
                    <div className="flex flex-1 flex-col gap-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 w-full">
                        <p className="font-montserrat font-medium text-[13px] text-foreground truncate group-hover:text-purple transition-colors">
                          {task.title}
                        </p>
                        <span className="font-montserrat text-[10px] text-muted-foreground shrink-0">
                          {task.reference}
                        </span>
                      </div>

                      {(task.client || task.trip) && (
                        <p className="font-montserrat text-[12px] text-muted-foreground truncate">
                          {[task.client, task.trip].filter(Boolean).join(" · ")}
                        </p>
                      )}

                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 font-montserrat font-medium text-[11px] px-1.5 py-0.5 rounded-sm",
                            isOverdue
                              ? "text-destructive bg-destructive/10"
                              : "text-warning bg-warning/10",
                          )}
                        >
                          <Clock className="size-3 shrink-0" />
                          {task.attentionLabel ? `${task.attentionLabel} · ${task.dueLabel}` : task.dueLabel}
                        </span>
                        {task.priorityLabel && (
                          <span className="font-montserrat text-[10px] text-muted-foreground">
                            {task.priorityLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between p-3 border-t border-border bg-secondary/30">
            <button
              type="button"
              onClick={() => handleViewAll("MINE")}
              className="inline-flex items-center gap-1.5 font-montserrat font-medium text-[12px] text-purple hover:text-purple/80 cursor-pointer"
            >
              Open My Tasks
              <ArrowRight className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={handleOpenBoard}
              className="font-montserrat text-[12px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Tasks Board
            </button>
          </div>
    </>
  );
}
