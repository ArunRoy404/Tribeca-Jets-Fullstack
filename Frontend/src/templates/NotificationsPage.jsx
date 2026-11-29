"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import BgPanel from "@/components/common/BgPanel";
import FilterTabs from "@/components/table/common/FilterTabs";
import PageSizeSelect from "@/components/table/common/PageSizeSelect";
import TablePagination from "@/components/table/common/TablePagination";
import TableStatus from "@/components/table/common/TableStatus";
import NotificationItem from "@/components/common/notifications/NotificationItem";
import { Button } from "@/components/ui/button";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useNotificationsParams,
  useUnreadNotificationCount,
} from "@/hooks/notifications";
import { toNotification } from "@/lib/notification";

const TAB = { ALL: "All", UNREAD: "Unread" };

/**
 * Notifications (Feedback B7) — every notice you have had, newest first, paged
 * by the server. The bell shows the latest; this is the rest. The tab, page
 * and page size are in the URL.
 */
export default function NotificationsPage() {
  const router = useRouter();
  const { values, setValues, queryParams, goToPage } = useNotificationsParams();
  // `unread=false` would ask for only the read ones; "All" sends nothing.
  const params = useMemo(() => {
    const { unread, ...rest } = queryParams;
    return unread ? { ...rest, unread: true } : rest;
  }, [queryParams]);

  const { data, isPending, error, refetch } = useNotifications(params);
  const { data: unreadData } = useUnreadNotificationCount();
  const { mutate: markRead } = useMarkNotificationRead();
  const { mutate: markAllRead, isPending: markingAll } = useMarkAllNotificationsRead();

  const items = useMemo(() => (data?.data ?? []).map(toNotification), [data?.data]);
  const meta = data?.meta;
  const unread = unreadData?.unread ?? 0;

  const handleOpen = (item) => {
    if (item?.unread) markRead(item.id);
    if (item?.link) router.push(item.link);
  };

  return (
    <div className="flex flex-col gap-6 px-4 sm:px-6 py-6 pb-8">
      <BgPanel
        src="/dashboard/bg/financial-attention.png"
        imageOpacity="opacity-50"
        blur="backdrop-blur-[24px]"
        gradient="from-white/90 to-[#e5eeff]/90"
        rounded="rounded-md"
        className="border border-border w-full"
        contentClassName="flex flex-col items-start w-full"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 w-full bg-sidebar border-b border-border">
          <FilterTabs
            options={[TAB.ALL, TAB.UNREAD]}
            value={values.unread ? TAB.UNREAD : TAB.ALL}
            onValueChange={(tab) => setValues({ unread: tab === TAB.UNREAD })}
          />
          <div className="flex flex-wrap items-center gap-2">
            <PageSizeSelect value={values.limit} onChange={(limit) => setValues({ limit })} />
            {unread > 0 && (
              <Button variant="outline" size="sm" disabled={markingAll} onClick={() => markAllRead()} className="gap-2 px-3 sm:px-4">
                <CheckCheck className="size-3.5" />
                Mark all read
              </Button>
            )}
          </div>
        </div>

        {isPending || error || items.length === 0 ? (
          <TableStatus
            isLoading={isPending}
            error={error}
            isEmpty={!items.length}
            emptyMessage={values.unread ? "No unread notifications." : "No notifications yet."}
            emptyHint={values.unread ? "Everything has been read." : "Bookings and undelivered emails will appear here."}
            onRetry={refetch}
          />
        ) : (
          <div className="flex flex-col divide-y divide-border/60 w-full bg-white">
            {items.map((item) => (
              <NotificationItem key={item.id} item={item} onOpen={handleOpen} className="px-4 sm:px-5" />
            ))}
          </div>
        )}

        {meta && meta.total > 0 && (
          <TablePagination
            totalCount={meta.total}
            itemLabel="notifications"
            page={meta.page}
            pageCount={meta.totalPages}
            onPrev={() => goToPage(meta.page - 1, meta.totalPages)}
            onNext={() => goToPage(meta.page + 1, meta.totalPages)}
            onPageChange={(page) => goToPage(page, meta.totalPages)}
          />
        )}
      </BgPanel>
    </div>
  );
}
