"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CommonInput from "@/components/common/CommonInput";
import DatePicker from "@/components/common/DatePicker";
import { usePayFet } from "@/hooks/fet/usePayFet";
import { optionalNumber, optionalText } from "@/lib/form";

/**
 * "Mark paid to IRS" (FET · PAY): one IRS payment over the selected entries.
 * The amount is what was actually paid — it may differ from the entries' FET,
 * and the API stores it as entered and reports the difference.
 */
export default function PayIrsDialog({ open, onOpenChange, entryIds = [], onPaid }) {
  const [form, setForm] = useState({ paidAt: "", amount: "", reference: "", notes: "" });
  const { mutate, isPending } = usePayFet();
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e?.target ? e.target.value : e }));

  const submit = (e) => {
    e.preventDefault();
    mutate(
      {
        entryIds,
        paidAt: form.paidAt,
        amount: optionalNumber(form.amount),
        reference: optionalText(form.reference),
        notes: optionalText(form.notes),
      },
      {
        onSuccess: () => {
          setForm({ paidAt: "", amount: "", reference: "", notes: "" });
          onPaid?.();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl p-6 gap-4 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Mark Paid to IRS</DialogTitle>
          <DialogDescription>
            {entryIds.length} {entryIds.length === 1 ? "entry" : "entries"} selected. Reported and unreported entries can
            both be paid. Enter the amount actually paid; any difference from the entries&apos; FET is kept as it is.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-1.5">
            <span className="font-montserrat font-medium text-[13px] text-foreground">Paid on</span>
            <DatePicker value={form.paidAt} onChange={set("paidAt")} placeholder="Choose the payment date" />
          </div>
          <CommonInput
            name="irs-amount"
            label="Amount paid to IRS, USD"
            type="number"
            step="0.01"
            min="0.01"
            required
            value={form.amount}
            onChange={set("amount")}
          />
          <CommonInput name="irs-reference" label="Reference (Optional)" value={form.reference} onChange={set("reference")} />
          <CommonInput name="irs-notes" type="textarea" label="Notes (Optional)" value={form.notes} onChange={set("notes")} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange?.(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !form.paidAt || !form.amount || !entryIds.length}>
              {isPending ? "Saving…" : "Mark Paid to IRS"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
