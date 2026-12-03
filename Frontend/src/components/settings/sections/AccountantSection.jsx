"use client";
import CommonInput from "@/components/common/CommonInput";
import { useSettingsSection } from "@/hooks/settings";
import SettingsCard from "../SettingsCard";
import SettingsSelect from "../SettingsSelect";
import SettingsButton from "../SettingsButton";
import SettingsSectionStatus from "../SettingsSectionStatus";
export default function AccountantSection() {
  const s = useSettingsSection("accountant");
  if (s.isPending || s.error)
    return (
      <SettingsSectionStatus
        isPending={s.isPending}
        error={s.error}
        onRetry={s.refetch}
      />
    );
  return (
    <SettingsCard
      title="Accountant"
      description="Defaults for the report generator and compose form. Nothing is sent automatically."
    >
      {Object.entries({
        accountantName: "Name",
        accountantEmail: "Email",
        accountantCc: "CC (comma separated)",
        fetReportSubject: "Default subject",
        fetReportBody: "Default body",
      }).map(([key, label]) => (
        <CommonInput
          key={key}
          name={key}
          label={label}
          type={
            key === "fetReportBody"
              ? "textarea"
              : key === "accountantEmail"
                ? "email"
                : "text"
          }
          value={s.values[key]}
          onChange={(e) => s.set(key)(e.target.value)}
          disabled={!s.canEdit}
        />
      ))}
      <p className="text-sm text-muted-foreground">
        Merge fields:{" "}
        {
          "{report_number} {report_period} {report_fet_total} {report_entry_count} {accountant_name} {broker_name}"
        }
      </p>
      <SettingsSelect
        value={s.values.fetReportPeriod}
        label="Default reporting period"
        onChange={s.set("fetReportPeriod")}
        disabled={!s.canEdit}
        options={[
          { value: "MONTH", label: "Month" },
          { value: "QUARTER", label: "Quarter" },
        ]}
      />
      {s.canEdit && (
        <SettingsButton onClick={s.save} disabled={!s.isDirty || s.isSaving}>
          Save changes
        </SettingsButton>
      )}
    </SettingsCard>
  );
}
