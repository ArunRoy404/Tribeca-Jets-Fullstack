"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowRight, BellOff, CheckCheck, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useTasks } from "@/hooks/tasks";
import { useCurrentUser } from "@/hooks/auth/useCurrentUser";
import { usePermissions } from "@/hooks/common/usePermissions";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from "@/hooks/notifications";
import { Action, Module } from "@/lib/access";
import { toTask } from "@/lib/task";
import { toNotification } from "@/lib/notification";
import { toISODate } from "@/lib/date";
import NotificationItem from "@/components/common/notifications/NotificationItem";
import TasksDuePanel from "@/components/common/notifications/TasksDuePanel";

const LIMIT = 10;
const TABS = { NOTIFICATIONS: "notifications", TASKS: "tasks" };

/**
 * The bell (Feedback B7): **your notifications** — a booking, an email that
 * was not delivered — and, on the second tab, **your tasks due today or
 * overdue**, which was the whole bell before notifications existed. The badge
 * counts both. Opening a notification marks it read and goes to its page;
 * "View all" opens the full list.
 */
export default function NotificationPopover({ showViewAll = true }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(TABS.NOTIFICATIONS);
  const { data: me } = useCurrentUser();
  const { canAccess } = usePermissions();

  const mayViewTasks = canAccess(Module.TASKS, Action.VIEW);
  const today = toISODate(new Date());

  const { data: unreadData } = useUnreadNotificationCount({ enabled: Boolean(me?.id) });
  const unread = unreadData?.unread ?? 0;
  const { data: noticeData, isPending: noticesPending } = useNotifications(
    { limit: LIMIT },
    { enabled: Boolean(me?.id) && open },
  );
  const notices = useMemo(() => (noticeData?.data ?? []).map(toNotification), [noticeData?.data]);
  const { mutate: markRead } = useMarkNotificationRead();
  const { mutate: markAllRead, isPending: markingAll } = useMarkAllNotificationsRead();

  const { data, isPending } = useTasks(
    { view: "ATTENTION", assigneeId: me?.id, limit: LIMIT, on: today },
    { enabled: Boolean(me?.id) && mayViewTasks },
  );
  const tasks = useMemo(() => (data?.data ?? []).map(toTask), [data?.data]);
  const tasksDue = mayViewTasks ? data?.meta?.total ?? 0 : 0;
  const badge = unread + tasksDue;
  const activeTab = mayViewTasks ? tab : TABS.NOTIFICATIONS;

  const go = (href) => {
    setOpen(false);
    router.push(href);
  };

  const handleOpenNotice = (item) => {
    if (item?.unread) markRead(item.id);
    if (item?.link) go(item.link);
  };

  const label = [
    unread ? `${unread} unread notification${unread === 1 ? "" : "s"}` : null,
    tasksDue ? `${tasksDue} task${tasksDue === 1 ? "" : "s"} due` : null,
  ].filter(Boolean).join(", ") || "Notifications";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={label}
        className="relative bg-secondary flex items-center justify-center rounded-lg size-9 sm:size-11 cursor-pointer shrink-0 outline-none hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-purple/50 transition-colors"
      >
        <div className="relative size-5 sm:size-6">
          <Image
            src="/dashboard/icons/bell-1.svg"
            alt=""
            width={17}
            height={17}
            className="absolute left-[3px] top-[5px] w-[17px] h-[17px]"
          />
          <Image
            src="/dashboard/icons/bell-2.svg"
            alt=""
            width={6}
            height={2}
            className="absolute left-[9px] top-[23px] w-[6px] h-[2px]"
          />
          {badge > 0 && (
            <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-destructive text-white text-[10px] font-outfit font-semibold leading-none shadow-sm">
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </div>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-[380px] max-w-[calc(100vw-2rem)] p-0 gap-0 shadow-2xl border border-border rounded-xl overflow-hidden bg-white z-50"
      >
        <div className="flex flex-col gap-3 p-4 pb-0 border-b border-border bg-white">
          <div className="flex items-center justify-between">
            <p className="font-montserrat font-bold text-[16px] text-foreground">Notifications</p>
            {activeTab === TABS.NOTIFICATIONS && unread > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={() => markAllRead()}
                className="inline-flex items-center gap-1 text-[12px] font-montserrat font-medium text-purple hover:underline cursor-pointer disabled:opacity-60"
              >
                <CheckCheck className="size-3.5" />
                Mark all read
              </button>
            )}
            {activeTab === TABS.TASKS && tasksDue > 0 && (
              <button
                type="button"
                onClick={() => go("/dashboard/tasks-board?view=ATTENTION")}
                className="text-[12px] font-montserrat font-medium text-purple hover:underline cursor-pointer"
              >
                View all
              </button>
            )}
          </div>
          <div className="flex items-center gap-4" role="tablist">
            <TabButton active={activeTab === TABS.NOTIFICATIONS} onClick={() => setTab(TABS.NOTIFICATIONS)} count={unread}>
              Notifications
            </TabButton>
            {mayViewTasks && (
              <TabButton active={activeTab === TABS.TASKS} onClick={() => setTab(TABS.TASKS)} count={tasksDue} tone="destructive">
                Tasks due
              </TabButton>
            )}
          </div>
        </div>

        {activeTab === TABS.NOTIFICATIONS ? (
          <>
            {noticesPending && (
              <div className="flex flex-col items-center justify-center py-10 gap-2">
                <Loader2 className="size-5 animate-spin text-purple" />
                <p className="text-[12px] font-montserrat text-muted-foreground">Loading notifications…</p>
              </div>
            )}
            {!noticesPending && notices.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 px-4 text-center gap-2.5">
                <div className="flex items-center justify-center size-10 rounded-full bg-secondary text-muted-foreground">
                  <BellOff className="size-5" />
                </div>
                <p className="font-montserrat text-[12px] text-muted-foreground">No notifications yet.</p>
              </div>
            )}
            {!noticesPending && notices.length > 0 && (
              <div className="flex flex-col divide-y divide-border/60 max-h-[360px] overflow-y-auto">
                {notices.map((item) => (
                  <NotificationItem key={item.id} item={item} onOpen={handleOpenNotice} />
                ))}
              </div>
            )}
            {showViewAll && <div className="flex items-center justify-between p-3 border-t border-border bg-secondary/30">
              <button
                type="button"
                onClick={() => go("/dashboard/notifications")}
                className="inline-flex items-center gap-1.5 font-montserrat font-medium text-[12px] text-purple hover:text-purple/80 cursor-pointer"
              >
                View all notifications
                <ArrowRight className="size-3.5" />
              </button>
            </div>}
          </>
        ) : (
          <TasksDuePanel
            tasks={tasks}
            isPending={isPending}
            onSelectTask={(taskId) => go(`/dashboard/tasks-board?task=${taskId}`)}
            onViewAll={(view = "MINE") => go(`/dashboard/tasks-board?view=${view}`)}
            onOpenBoard={() => go("/dashboard/tasks-board")}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

function TabButton({ active, onClick, count, tone = "purple", children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 pb-2.5 -mb-px border-b-2 font-montserrat text-[13px] cursor-pointer transition-colors",
        active ? "border-purple text-foreground font-semibold" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
      {count > 0 && (
        <span
          className={cn(
            "px-1.5 py-px rounded-full text-[10px] font-semibold",
            tone === "destructive" ? "bg-destructive/10 text-destructive" : "bg-purple/10 text-purple",
          )}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}
