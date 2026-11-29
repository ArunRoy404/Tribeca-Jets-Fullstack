"use client";

import ComposeEmailDialog from "@/components/common/email/ComposeEmailDialog";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Action, Module } from "@/lib/access";

/** Shared by the row menu, mobile cards and invoice detail. */
export default function EmailInvoiceDialog({ invoice, onOpenChange }) {
  const { canAccess } = usePermissions();
  return <ComposeEmailDialog open={Boolean(invoice)} onOpenChange={onOpenChange}
    context={{ clientId: invoice?.clientId, tripId: invoice?.billedElsewhere ? undefined : invoice?.tripId, invoiceId: invoice?.id }}
    category="PAYMENT" defaultTemplateName="Invoice" title="Email Invoice"
    markSent={invoice?.rawStatus === "DRAFT" && canAccess(Module.RECEIVABLES, Action.CREATE)}
    description="Email this invoice with its PDF attached. A draft is marked sent only when delivery is configured and you may mark invoices sent." />;
}
