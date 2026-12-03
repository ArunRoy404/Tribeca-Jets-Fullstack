"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import FormField from "@/components/trips/FormField";
import { useChangeLeadOrigin } from "@/hooks/trips";
import { LEAD_ORIGINS, formatLeadOrigin } from "@/lib/commissionRates";

/**
 * Changes who generated a booking's lead (B14a), with a reason. A pending,
 * not-overridden automatic broker commission is re-priced from the rate it
 * copied; anything else is left alone, and the toast says so.
 */
export default function LeadOriginDialog({ open, onOpenChange, tripId, leadOrigin }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6 gap-4">
        {open && <LeadOriginForm tripId={tripId} leadOrigin={leadOrigin} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function LeadOriginForm({ tripId, leadOrigin, onDone }) {
  const [value, setValue] = useState(leadOrigin === "TRIBECA" ? "BROKER" : leadOrigin === "BROKER" ? "TRIBECA" : "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState({});
  const { mutate, isPending } = useChangeLeadOrigin();

  const handleSubmit = (event) => {
    event.preventDefault();
    const next = {};
    if (!value) next.leadOrigin = "Choose who generated the lead";
    if (reason.trim().length < 3) next.reason = "Give a reason for the change";
    setErrors(next);
    if (Object.keys(next).length) return;
    mutate(
      { id: tripId, leadOrigin: value, reason: reason.trim() },
      { onSuccess: onDone, onError: (error) => setErrors(error?.fieldErrors ?? {}) },
    );
  };

  return (
    <>
      <div className="border-b border-secondary pb-4 w-full">
        <DialogTitle className="font-montserrat font-bold text-[20px] text-foreground leading-none">Lead origin</DialogTitle>
        <p className="font-montserrat text-[12px] text-muted-foreground mt-2">Now: {formatLeadOrigin(leadOrigin)}</p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
        <FormField label="Who generated the lead" error={errors.leadOrigin}>
          <CommonSelect
            value={value}
            onChange={setValue}
            options={LEAD_ORIGINS.filter((origin) => origin !== leadOrigin).map((origin) => ({ value: origin, label: formatLeadOrigin(origin) }))}
            placeholder="Choose"
          />
        </FormField>
        <FormField label="Reason" error={errors.reason}>
          <CommonInput type="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why the origin is changing" maxLength={500} />
        </FormField>
        <div className="border-t border-secondary flex gap-2 justify-end items-center pt-4 w-full">
          <Button type="button" variant="outline" className="gap-2 px-4" onClick={onDone}>
            <X className="size-4" />
            Cancel
          </Button>
          <Button type="submit" disabled={isPending} className="gap-2 px-4">
            <Save className="size-4" />
            Save
          </Button>
        </div>
      </form>
    </>
  );
}
