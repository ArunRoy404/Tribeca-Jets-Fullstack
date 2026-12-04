"use client";

import TopNav from "@/components/dashboard/nav/TopNav";
import { useCurrentUser } from "@/hooks/auth";
import { toDisplayUser } from "@/lib/user";
import { portalTitleFor } from "./portalNav";

/** The shared header with portal titles and the partner's own notification bell. */
export default function PortalTopNav() {
  const { data: user, isLoading } = useCurrentUser();

  return <TopNav user={toDisplayUser(user, { isLoading })} titleFor={portalTitleFor} showNotifications notificationViewAll={false} />;
}
