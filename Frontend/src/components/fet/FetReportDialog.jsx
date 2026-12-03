"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import ComposeEmailDialog from "@/components/common/email/ComposeEmailDialog";
import TableStatus from "@/components/table/common/TableStatus";
import { useFetReport } from "@/hooks/fet/useFetReports";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";
import { fetReportFileUrl } from "@/lib/fet";
import { formatMoneyExact } from "@/lib/money";
import { formatTimestamp } from "@/lib/archive";
import { formatFetRate } from "@/lib/quote";
import { formatEmailStatus } from "@/lib/email";
export default function FetReportDialog({ id, onClose }) {
  const { data: r, isPending, error, refetch } = useFetReport(id);
  const { canAccess } = usePermissions();
  const [compose, setCompose] = useState(false);
  return (
    <>
      <Dialog
        open={Boolean(id) && !compose}
        onOpenChange={(open) => !open && onClose()}
      >
        <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogTitle>{r?.number ?? "FET report"}</DialogTitle>
          {isPending || error ? (
            <TableStatus
              isLoading={isPending}
              error={error}
              onRetry={refetch}
            />
          ) : (
            r && (
              <>
                <p>
                  {r.period} ? {r.entryCount} entries ? Taxable{" "}
                  {formatMoneyExact(r.taxableTotal)} ? FET{" "}
                  {formatMoneyExact(r.fetTotal)}
                </p>
                <p className="text-sm text-muted-foreground">
                  Generated {formatTimestamp(r.createdAt)} by{" "}
                  {[r.createdBy?.firstName, r.createdBy?.lastName]
                    .filter(Boolean)
                    .join(" ") || "—"}
                  .{" "}
                  {r.sentAt
                    ? `First accepted ${formatTimestamp(r.sentAt)}`
                    : "Not yet delivered to a mail server."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {canAccess(Module.FET, Action.EXPORT) &&
                    ["pdf", "xlsx", "csv"].map((f) => (
                      <Button key={f} variant="outline" asChild>
                        <a href={fetReportFileUrl(id, f)}>
                          Download {f === "xlsx" ? "Excel" : f.toUpperCase()}
                        </a>
                      </Button>
                    ))}
                  {canAccess(Module.FET, Action.SEND) && !r.deletedAt && (
                    <Button onClick={() => setCompose(true)}>
                      {r.sentAt ? "Resend to accountant" : "Send to accountant"}
                    </Button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        {[
                          "Type",
                          "Trip / Invoice",
                          "Legs",
                          "Payment date",
                          "Payment",
                          "Taxable",
                          "FET",
                          "Rate",
                          "Correction",
                        ].map((h) => (
                          <th className="p-2 text-left" key={h}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {r.lines.map((l) => (
                        <tr key={l.id} className="border-t">
                          <td className="p-2">{l.type}</td>
                          <td className="p-2">
                            {l.tripNumber ?? "No trip"} / {l.invoiceNumber}
                          </td>
                          <td className="p-2">{l.legs || "—"}</td>
                          <td className="p-2">{l.paymentDate}</td>
                          <td className="p-2">
                            {formatMoneyExact(l.paymentAmount)}
                          </td>
                          <td className="p-2">{formatMoneyExact(l.taxable)}</td>
                          <td className="p-2">{formatMoneyExact(l.fet)}</td>
                          <td className="p-2">{formatFetRate(l.rate)}</td>
                          <td className="p-2">
                            {[l.kind, l.effectiveDate, l.reason]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <h3 className="font-semibold">Send history</h3>
                {!r.sends.length && <p>No sends recorded.</p>}
                {r.sends.map((s) => (
                  <div className="border rounded p-3 text-sm" key={s.id}>
                    <p>
                      {s.toEmail}
                      {s.cc?.length ? ` · CC ${s.cc.join(", ")}` : ""} ·{" "}
                      {formatEmailStatus(s.status)}
                    </p>
                    <p>
                      {formatTimestamp(s.createdAt)} ·{" "}
                      {[s.createdBy?.firstName, s.createdBy?.lastName]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </p>
                    {s.error && <p>{s.error}</p>}
                    {s.status === "LOGGED" && (
                      <p>
                        No mail server is configured. This report was not
                        delivered; entries remain outstanding.
                      </p>
                    )}
                  </div>
                ))}
              </>
            )
          )}
        </DialogContent>
      </Dialog>
      <ComposeEmailDialog
        open={compose}
        onOpenChange={setCompose}
        context={{ fetReportId: id }}
        title="Send to accountant"
        description="Preview the message and attached report before sending. Entries are reported only when the mail server accepts the email."
        onSent={() => refetch()}
      />
    </>
  );
}
