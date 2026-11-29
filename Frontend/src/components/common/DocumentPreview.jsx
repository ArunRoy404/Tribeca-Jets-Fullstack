"use client";
import { PhotoTile } from "@/components/common/photo-tile";
import { uploadUrl, passthroughImageLoader } from "@/services/uploads.service";
import { useBranding } from "@/hooks/settings";

export function DocumentHeading({ title, reference, subtitle, date, status }) {
  return <div className="font-montserrat min-w-0 space-y-2">
    <p className="text-document-accent text-xs font-semibold uppercase tracking-widest">{title}</p>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h2 className="text-xl font-bold break-words">{reference || "—"}</h2>
      <p className="text-xs text-muted-foreground">{status}</p>
    </div>
    <p className="text-sm break-words">{subtitle}</p>
    {date && <p className="text-xs text-muted-foreground">{date}</p>}
  </div>;
}
export function DocumentSection({ title, children }) {
  return <section className="font-montserrat min-w-0 space-y-3 w-full">
    <h3 className="border-b border-border pb-2 text-document-accent text-xs font-semibold uppercase tracking-widest">{title}</h3>
    {children}
  </section>;
}
export function DocumentGrid({ items }) {
  return <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
    {items?.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs uppercase text-muted-foreground mb-1">{label}</dt><dd className="break-words whitespace-pre-wrap">{value ?? "—"}</dd></div>)}
  </dl>;
}
export function DocumentRoute({ origin, destination, departure, secondary }) {
  return <div className="bg-page-bg border-y border-border p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 font-montserrat">
    <p className="text-lg font-bold break-words">{origin || "—"} → {destination || "—"}</p>
    <div className="text-xs text-muted-foreground sm:text-right break-words"><p>{departure || "—"}</p><p>{secondary}</p></div>
  </div>;
}
/** Wrap cells on small screens; preserve the document's columns without a scroll surface. */
export function DocumentTable({ columns, rows }) {
  return <table className="w-full table-fixed border-collapse font-montserrat text-xs sm:text-sm">
    <thead className="bg-page-bg"><tr>{columns?.map((column) => <th key={column.label} style={column.width ? { width: column.width } : undefined} className={`p-2 border-b border-border text-muted-foreground font-semibold text-xs break-words ${column.right ? "text-right" : "text-left"}`}>{column.label}</th>)}</tr></thead>
    <tbody>{rows?.map((row, i) => <tr key={i}>{row?.map((cell, j) => <td key={j} className={`p-2 border-b border-border align-top break-words whitespace-pre-wrap ${columns?.[j]?.right ? "text-right tabular-nums" : "text-left"}`}>{cell ?? "—"}</td>)}</tr>)}</tbody>
  </table>;
}
export function DocumentAdvisor({ broker }) {
  const { data: branding } = useBranding();
  if (!branding?.documents?.showBrokerContact || !broker) return null;
  return <DocumentSection title="Your Charter Advisor"><p className="text-sm break-words">{[broker.firstName, broker.lastName].filter(Boolean).join(" ") || "—"}</p><p className="text-xs break-words">{[broker.email, broker.phone].filter(Boolean).join(" · ")}</p></DocumentSection>;
}
export function DocumentFooter() {
  const { data: branding } = useBranding();
  const contact = branding?.contact;
  return <footer className="border-t border-border pt-3 text-xs font-montserrat text-muted-foreground text-center break-words space-y-2">
    {contact && <p>{[branding?.companyName, contact.website, contact.email, contact.phone, contact.address].filter(Boolean).join(" · ")}</p>}
    <p>{contact?.clientServicesLabel || branding?.companyName || "—"}</p>
  </footer>;
}

export function DocumentPhotos({ photos }) {
  const present = photos?.filter(photo => photo.url) ?? [];
  if (!present.length) return null;
  const images = present.map(photo => ({ src: uploadUrl(photo.url), alt: photo.label, loader: passthroughImageLoader }));
  return <div className="grid grid-cols-2 gap-2 sm:gap-4 w-full min-w-0">{present.map((photo, index) => <PhotoTile key={photo.label} src={uploadUrl(photo.url)} alt={photo.label} label={photo.label} images={images} index={index} loader={passthroughImageLoader} />)}</div>;
}
