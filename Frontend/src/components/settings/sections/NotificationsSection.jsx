"use client";
import CommonInput from "@/components/common/CommonInput";

import { useSettingsSection } from "@/hooks/settings";
import {
  FOLLOW_UP_REMINDER_OPTIONS,
  PAYMENT_REMINDER_OPTIONS,
  QUOTE_EXPIRY_WARNING_OPTIONS,
} from "@/lib/settings";
import SettingsCard from "../SettingsCard";
import SettingRow from "../SettingRow";
import SettingsSelect from "../SettingsSelect";
import SettingsButton from "../SettingsButton";
import SettingsSectionStatus from "../SettingsSectionStatus";

/**
 * WhatsApp, weather alerts, the empty-leg email importer and flight alerts to
 * clients are not offered: each waits on an integration that does not exist
 * (MODULE_FEATURE_STATUS.md, Settings).
 */
export default function NotificationsSection() {
  const {
    values: notifications,
    set,
    save,
    isDirty,
    isSaving,
    canEdit,
    isPending,
    error,
    refetch,
  } = useSettingsSection("notifications");

  if (isPending || error)
    return (
      <SettingsSectionStatus
        isPending={isPending}
        error={error}
        onRetry={refetch}
      />
    );

  return (
    <>
      <SettingsCard
        title="Notification channels"
        description="How brokers and administrators receive operational alerts. The bell always shows notifications."
      >
        <SettingRow
          label="Email notifications"
          description="Send a copy of every notification by email. The bell always shows them."
          checked={notifications?.notificationEmailsEnabled}
          onCheckedChange={set("notificationEmailsEnabled")}
          disabled={!canEdit}
        />
        <p className="text-xs text-muted-foreground">
          Invitations, password resets and codes, two-factor codes, password
          changed notices and composed emails are not covered by this switch.
        </p>
      </SettingsCard>

      <SettingsCard
        title="Operational automation"
        description="Operational reminders appear in the bell and, while enabled, by email."
      >
        <SettingRow
          label="Automatic flight alerts"
          description="Tell the assigned broker when someone else changes a flight status."
          checked={notifications?.flightAlertsToBrokers}
          onCheckedChange={set("flightAlertsToBrokers")}
          disabled={!canEdit}
        />
        <SettingRow
          label="Client follow-up reminders"
          description="Tell the client’s broker when a follow-up is near; administrators are told if no broker is assigned."
          checked={notifications?.followUpReminders}
          onCheckedChange={set("followUpReminders")}
          disabled={!canEdit}
        />
        <SettingRow
          label="Payment reminders"
          description="Tell the broker and administrators when an invoice is coming due, due today or overdue, and whoever may pay operator bills when a bill is."
          checked={notifications?.paymentReminders}
          onCheckedChange={set("paymentReminders")}
          disabled={!canEdit}
        />
        <SettingRow
          label="Quote expiration reminders"
          description="Warn the quote’s broker before a sent quote expires; administrators are told if no broker is assigned."
          checked={notifications?.quoteExpiryReminders}
          onCheckedChange={set("quoteExpiryReminders")}
          disabled={!canEdit}
        />
      </SettingsCard>

      <SettingsCard title="FET deadlines" description="FET deadlines run from the client payment date; overdue reminders repeat daily while unsent.">
        <SettingRow label="FET reminders" checked={notifications?.fetReminders} onCheckedChange={set("fetReminders")} disabled={!canEdit} />
        <CommonInput type="number" label="FET due after payment (days)" min="0" max="365" value={notifications?.fetDueDays ?? ""} onChange={e => set("fetDueDays")(Number(e.target.value))} disabled={!canEdit} />
        <CommonInput type="number" label="FET warning before due (days)" min="0" max="365" value={notifications?.fetWarningDays ?? ""} onChange={e => set("fetWarningDays")(Number(e.target.value))} disabled={!canEdit} />
      </SettingsCard>
      <SettingsCard
        title="Timing"
        description="Reminders are checked every five minutes. Unpaid overdue invoices and bills repeat weekly."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full">
          <SettingsSelect
            label="Quote Expiration Warning"
            value={notifications?.quoteExpiryWarningHours}
            onChange={set("quoteExpiryWarningHours")}
            disabled={!canEdit}
            options={QUOTE_EXPIRY_WARNING_OPTIONS}
          />
          <SettingsSelect
            label="Payment Reminder"
            value={notifications?.paymentReminderDays}
            onChange={set("paymentReminderDays")}
            disabled={!canEdit}
            options={PAYMENT_REMINDER_OPTIONS}
          />
          <SettingsSelect
            label="Follow-up Reminder"
            value={notifications?.followUpReminderMinutes}
            onChange={set("followUpReminderMinutes")}
            disabled={!canEdit}
            options={FOLLOW_UP_REMINDER_OPTIONS}
          />
        </div>
        {canEdit ? (
          <SettingsButton
            primary
            disabled={!isDirty || isSaving}
            onClick={save}
          >
            {isSaving ? "Saving…" : "Save Notification Settings"}
          </SettingsButton>
        ) : null}
      </SettingsCard>
    </>
  );
}
