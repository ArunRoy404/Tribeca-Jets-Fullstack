"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import DatePicker from "@/components/common/DatePicker";
import FormField from "@/components/trips/FormField";
import { useCreateRate } from "@/hooks/commissions";
import { useCurrentUser } from "@/hooks/auth";

const PERCENTS = [
  ["ownLeadPercent", "Broker-generated leads, %"],
  ["tribecaLeadPercent", "Tribeca-generated leads, %"],
  ["managementFeePercent", "Management fee, % of profit (0 = waived)"],
];

/**
 * A broker rate change (B14a, A1). Append-only: it starts on the day chosen —
 * today or later, never back-dated — and replaces nothing that came before.
 * A booking already made keeps the terms it copied; to change one, override
 * that booking. Prefilled with the current rates as a starting point only.
 */
export default function ChangeRatesDialog({ open, onOpenChange, brokerId, current }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl rounded-2xl p-6 gap-4 max-h-[90vh] overflow-y-auto">
        {open && <RatesForm brokerId={brokerId} current={current} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function RatesForm({ brokerId, current, onDone }) {
  const { data: me } = useCurrentUser();
  const today = me?.companyTimeZone ? new Intl.DateTimeFormat("en-CA", { timeZone: me.companyTimeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()) : "";
  const [form, setForm] = useState(() => ({
    ownLeadPercent: current?.ownLeadPercent ?? "",
    tribecaLeadPercent: current?.tribecaLeadPercent ?? "",
    managementFeePercent: current?.managementFeePercent ?? "",
    effectiveFrom: today,
    reason: "",
  }));
  const [errors, setErrors] = useState({});
  const set = (field) => (value) => setForm((prev) => ({ ...prev, [field]: value }));
  const { mutate, isPending } = useCreateRate();

  const handleSubmit = (event) => {
    event.preventDefault();
    const next = {};
    for (const [field] of PERCENTS) {
      const value = Number(form[field]);
      if (String(form[field]).trim() === "" || Number.isNaN(value) || value < 0 || value > 100) next[field] = "Enter a percentage from 0 to 100";
    }
    if (!form.effectiveFrom || (today && form.effectiveFrom < today)) next.effectiveFrom = "Choose today or a later day in the company time zone";
    if (form.reason.trim().length < 3) next.reason = "Give a reason for the change";
    setErrors(next);
    if (Object.keys(next).length) return;
    mutate(
      {
        brokerId,
        ownLeadPercent: Number(form.ownLeadPercent),
        tribecaLeadPercent: Number(form.tribecaLeadPercent),
        managementFeePercent: Number(form.managementFeePercent),
        effectiveFrom: form.effectiveFrom,
        reason: form.reason.trim(),
      },
      { onSuccess: onDone, onError: (error) => setErrors(error?.fieldErrors ?? {}) },
    );
  };

  return (
    <>
      <div className="border-b border-secondary pb-4 w-full">
        <DialogTitle className="font-montserrat font-bold text-[20px] text-foreground leading-none">Change rates</DialogTitle>
        <p className="font-montserrat text-[12px] text-muted-foreground mt-2">
          Bookings already made keep the rates they copied. A change can start today or later; to replace a scheduled
          change, add another for the same day. Nothing here can be deleted.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
          {PERCENTS.map(([field, label]) => (
            <FormField key={field} label={label} error={errors[field]}>
              <CommonInput type="number" min="0" max="100" step="0.01" value={form[field]} onChange={(e) => set(field)(e.target.value)} placeholder="e.g. 30" />
            </FormField>
          ))}
        </div>
        <FormField label="Starts on" error={errors.effectiveFrom}>
          <DatePicker value={form.effectiveFrom} onChange={set("effectiveFrom")} minDate={today} />
        </FormField>
        <FormField label="Reason" error={errors.reason}>
          <CommonInput type="textarea" value={form.reason} onChange={(e) => set("reason")(e.target.value)} placeholder="Why the rates are changing" maxLength={500} />
        </FormField>
        <div className="border-t border-secondary flex gap-2 justify-end items-center pt-4 w-full">
          <Button type="button" variant="outline" className="gap-2 px-4" onClick={onDone}>
            <X className="size-4" />
            Cancel
          </Button>
          <Button type="submit" disabled={isPending} className="gap-2 px-4">
            <Save className="size-4" />
            Save rates
          </Button>
        </div>
      </form>
    </>
  );
}
