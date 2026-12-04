import Link from "next/link";
import { usePermissions } from "@/hooks/common/usePermissions";
import { Module, Action } from "@/lib/access";

const references = /(TJ-\d+|Q-\d+|INV-\d{4}-\d+|COM-\d+)/g;
const destinations = {
  TJ: [Module.TRIPS, "trips"], Q: [Module.QUOTES, "quotes"],
  INV: [Module.RECEIVABLES, "invoices"], COM: [Module.COMMISSIONS, "commissions"],
};
/** React text nodes escape HTML. Only bold, bullets and our own CRM links render. */
export default function AssistantAnswer({ text = "" }) {
  const { canAccess } = usePermissions();
  const inline = (value) => value.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{inline(part.slice(2, -2))}</strong>;
    return part.split(references).map((chunk, j) => {
      const destination = destinations[chunk.split("-")[0]];
      return destination && /^(?:TJ|Q|INV|COM)-\d/.test(chunk) && canAccess(destination[0], Action.VIEW)
        ? <Link key={`${i}-${j}`} className="text-purple underline" href={`/dashboard/${destination[1]}?search=${encodeURIComponent(chunk)}`}>{chunk}</Link>
        : chunk;
    });
  });
  const lines = text.split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*[-*] /.test(lines[i])) {
      const items = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i])) {
        items.push(<li key={i}>{inline(lines[i].replace(/^\s*[-*] /, ""))}</li>); i++;
      }
      blocks.push(<ul className="list-disc pl-4" key={`list-${i}`}>{items}</ul>); i--;
    } else blocks.push(<p className="min-h-4 whitespace-pre-wrap" key={i}>{inline(lines[i])}</p>);
  }
  return blocks;
}
