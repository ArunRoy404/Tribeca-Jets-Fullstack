"use client";
import TribecaLetterhead from "@/components/common/TribecaLetterhead";
import { DocumentHeading, DocumentSection, DocumentGrid, DocumentRoute, DocumentTable, DocumentAdvisor, DocumentFooter, DocumentPhotos } from "@/components/common/DocumentPreview";

export default function QuoteDocumentPreview({ quote, aircraft, clientEmail, broker, photos }) {
  const prices = [["Base Charter Price", quote?.basePrice], ...(quote?.lineItems?.map(item => [item.label, item.amount]) ?? [])];
  if (quote?.fetEnabled) prices.push([`${quote?.fetIncluded ? "Includes " : ""}Federal Excise Tax (${quote?.fetRateLabel})`, quote?.fet]);
  return <div className="flex flex-col gap-5 w-full min-w-0">
    <TribecaLetterhead document />
    <DocumentHeading title={`QUOTE · Charter Quotation${quote?.version ? ` · Version ${quote.version}` : ""}`} status={quote?.status} reference={quote?.reference} subtitle={`Prepared for ${quote?.client || "—"}`} date={`Valid until ${quote?.expiry || "—"}`} />
    <DocumentRoute origin={quote?.origin} destination={quote?.destination} departure={quote?.departure} secondary={quote?.rawReturnDate ? `Return ${quote?.returnDate}` : "One-Way Charter"} />
    <DocumentSection title="Client & Aircraft Specification"><DocumentGrid items={[
      ["Client", quote?.client], ["Client Email", clientEmail], ["Passengers", quote?.passengers],
      ["Aircraft", aircraft?.model || quote?.aircraft], ["Tail Number", aircraft?.tailNumber], ["Cabin Category", aircraft?.category?.replaceAll("_", " ")],
      ["Seating Capacity", aircraft?.maxPassengers != null ? `${aircraft.maxPassengers} seats` : null], ["Operator", quote?.operator], ["Valid Through", quote?.expiry],
    ]} /></DocumentSection>
    <DocumentPhotos photos={[{ label: "Aircraft Exterior", url: photos?.exteriorImageUrl }, { label: "Aircraft Interior / Cabin", url: photos?.interiorImageUrl }]} />
    <DocumentSection title="Charter Investment Breakdown">
      <DocumentTable columns={[{ label: "Description", width: "70%" }, { label: "Amount", right: true }]} rows={prices} />
      <div className="flex justify-between gap-3 bg-page-bg p-3 font-semibold text-document-accent text-sm"><span>Total Charter Investment</span><span>{quote?.total || "—"}</span></div>
      {quote?.rawDeposit > 0 && <p className="text-sm">Deposit Required to Confirm: {quote?.deposit}</p>}
    </DocumentSection>
    {quote?.terms && <DocumentSection title="Terms & Conditions"><p className="text-sm whitespace-pre-wrap break-words">{quote.terms}</p></DocumentSection>}
    <DocumentAdvisor broker={broker} />
    <DocumentFooter />
  </div>;
}
