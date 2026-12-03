"use client";

import SettingsCard from "@/components/settings/SettingsCard";
import { useBrokerRates } from "@/hooks/commissions";
import { formatCalendarDate } from "@/lib/date";
import { RateFigures } from "./BrokerRatesPanel";

/**
 * A broker's own commission rates on My Account (B14a), read-only: only the
 * rates in force today. The schedule and the history are the administrator's.
 */
export default function MyCommissionRates({ userId }) {
  const { data, isPending, error } = useBrokerRates(userId);
  if (isPending || error) return null;
  const current = data?.current ?? null;
  return (
    <SettingsCard
      title="My commission rates"
      description={current ? `In force since ${formatCalendarDate(current.effectiveFrom)}. Set by an administrator.` : "Set by an administrator."}
    >
      {current ? (
        <RateFigures rate={current} />
      ) : (
        <p className="font-montserrat text-[12px] text-muted-foreground">No commission rates on file yet.</p>
      )}
    </SettingsCard>
  );
}
