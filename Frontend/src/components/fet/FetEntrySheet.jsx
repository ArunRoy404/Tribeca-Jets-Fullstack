"use client";
import { useState } from "react";
import DetailSheet from "@/components/common/DetailSheet";
import CommonInput from "@/components/common/CommonInput";
import CommonSelect from "@/components/common/CommonSelect";
import DatePicker from "@/components/common/DatePicker";
import { Button } from "@/components/ui/button";
import { useFetEntry } from "@/hooks/fet/useFetEntry";
import { useCorrectFetEntry } from "@/hooks/fet/useCorrectFetEntry";
import { useReportFetEntry } from "@/hooks/fet/useReportFetEntry";
import { useAdjustFetEntry } from "@/hooks/fet/useAdjustFetEntry";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import { formatMoney } from "@/lib/money";
import { formatCalendarDate, toDateInput } from "@/lib/date";
import { formatTimestamp } from "@/lib/archive";
import { optionalNumber } from "@/lib/form";

export default function FetEntrySheet({ id, onClose }) {
  const { data: row, error, isPending } = useFetEntry(id);
  const { canAccess } = usePermissions();
  const [note, setNote] = useState("");
  const [kind, setKind] = useState("NOTE");
  const [effectiveDate, setDate] = useState("");
  const [delta, setDelta] = useState("");
  const [taxable, setTaxable] = useState("");
  const correct = useCorrectFetEntry(),
    reported = useReportFetEntry(),
    adjust = useAdjustFetEntry();
  const frozen =
    row?.reported || row?.adjustments?.some((a) => a?.kind === "REOPEN");
  return (
    <DetailSheet
      open={Boolean(id)}
      onOpenChange={(open) => !open && onClose?.()}
      showLetterhead={false}
      resetKey={id}
    >
      <h2 className="text-lg font-semibold">FET entry</h2>
      {isPending && <p>Loading entry…</p>}
      {error && <p role="alert">{error?.message}</p>}
      {row && (
        <>
          <p>
            Invoice {row?.invoice?.reference ?? "—"} · Trip{" "}
            {row?.trip?.reference ?? "—"}
          </p>
          {row?.client && (
            <p>
              {row?.client?.firstName} {row?.client?.lastName}
            </p>
          )}
          <p>
            Booked {formatTimestamp(row?.trip?.createdAt)} · Payment{" "}
            {formatCalendarDate(row?.paidAt)} · Due{" "}
            {formatCalendarDate(row?.dueDate)}
          </p>
          <p>
            Payment {formatMoney(row?.paymentAmount)} · Taxable{" "}
            {formatMoney(row?.netTaxable)} · FET {formatMoney(row?.netFet)}
          </p>
          <p>
            Collected: {row?.collected ? "Yes" : "Archived"} · Reported:{" "}
            {row?.reported ? "Yes" : "No"} · Paid to IRS:{" "}
            {row?.paidToIrs ? "Yes" : "No"}
          </p>
          {row?.trip?.legs?.map((leg, i) => (
            <p key={i}>
              {formatCalendarDate(leg?.departureDate)}{" "}
              {leg?.departureTime ?? "—"} · {leg?.originAirport?.icao} →{" "}
              {leg?.destinationAirport?.icao}
            </p>
          ))}
          <p>
            {row?.exempt
              ? `Exempt: ${row?.exemptReason}`
              : (row?.notes ?? "No notes")}
          </p>
          <h3 className="font-semibold">Corrections</h3>
          {row?.adjustments?.length ? (
            row?.adjustments?.map((a) => (
              <p key={a?.id}>
                {a?.kind} · {formatCalendarDate(a?.effectiveDate)} ·{" "}
                {formatMoney(a?.fetDelta)} · {a?.reason} ·{" "}
                {a?.reportedAt ? "Reported" : "Unreported"}
              </p>
            ))
          ) : (
            <p>No corrections</p>
          )}
          {canAccess(Module.FET, Action.EDIT) && !row?.deletedAt && (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (frozen)
                  adjust.mutate({
                    id,
                    kind: kind === "UNEXEMPT" ? "EXEMPT" : kind,
                    exempt: kind === "UNEXEMPT" ? false : undefined,
                    effectiveDate,
                    reason: note,
                    fetDelta: optionalNumber(delta),
                    taxableDelta: optionalNumber(taxable),
                  });
                else correct.mutate({ id, notes: note });
              }}
            >
              <CommonInput
                label={
                  frozen ? "Correction reason" : "Notes / exemption reason"
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
                required
              />
              {frozen && (
                <>
                  <CommonSelect
                    ariaLabel="Correction kind"
                    value={kind}
                    onChange={setKind}
                    options={[
                      "AMOUNT",
                      "REFUND",
                      "PAYMENT_DATE",
                      "EXEMPT",
                      "UNEXEMPT",
                      "REOPEN",
                      "NOTE",
                    ]}
                  />
                  <DatePicker value={effectiveDate} onChange={setDate} />
                  <CommonInput
                    type="number"
                    label="FET delta (Optional)"
                    value={delta}
                    onChange={(e) => setDelta(e.target.value)}
                    step="0.01"
                  />
                  <CommonInput
                    type="number"
                    label="Taxable delta (Optional)"
                    value={taxable}
                    onChange={(e) => setTaxable(e.target.value)}
                    step="0.01"
                  />
                </>
              )}
              <Button
                disabled={correct.isPending || adjust.isPending}
                type="submit"
              >
                {frozen ? "Add correction" : "Save notes"}
              </Button>
              {!frozen && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    correct.mutate({
                      id,
                      exempt: !row?.exempt,
                      exemptReason: row?.exempt ? null : note,
                    })
                  }
                >
                  {row?.exempt ? "Remove exemption" : "Mark exempt"}
                </Button>
              )}
              {!row?.reported && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => reported.mutate({ id, note })}
                >
                  Mark reported manually (sends no email)
                </Button>
              )}
              <p className="text-sm text-muted-foreground">
                Amounts and payment dates on unreported entries are corrected in
                Invoices. A reported snapshot stays frozen.
              </p>
            </form>
          )}
          {row?.irsPaymentId && (
            <p>
              IRS payment {row?.irsPaymentId}. Manage undo or restore in IRS
              payment history.
            </p>
          )}
          <h3 className="font-semibold">Audit</h3>
          {row?.audit?.map((a) => (
            <p key={a?.id}>
              {formatTimestamp(a?.createdAt)} · {a?.action}
            </p>
          ))}
          <p className="text-xs text-muted-foreground">
            Payment reference: {row?.paymentId} · {toDateInput(row?.paidAt)}
          </p>
        </>
      )}
    </DetailSheet>
  );
}
