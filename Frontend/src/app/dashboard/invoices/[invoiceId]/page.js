import { redirect } from "next/navigation";

/** Notification links open the existing URL-driven invoice detail sheet. */
export default async function Page({ params }) {
  const { invoiceId } = await params;
  redirect(`/dashboard/invoices?invoice=${encodeURIComponent(invoiceId)}`);
}
