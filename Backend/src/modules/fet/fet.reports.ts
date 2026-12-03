import { fromCents, toCents } from '../../common/money/cents.js';
import { effectiveFetDates } from './fet.amounts.js';
import type { ReportSelection } from './fet.dto.js';
import type { FetReportPeriodKind } from '../../generated/prisma/enums.js';
import { invoiceNumber } from '../receivables/receivables.amounts.js';

export function reportPeriod(input: ReportSelection): {
  kind: FetReportPeriodKind;
  from: Date | null;
  to: Date | null;
  label: string;
} {
  if ('entryIds' in input)
    return { kind: 'ENTRIES', from: null, to: null, label: 'Selected entries' };
  if ('outstanding' in input)
    return {
      kind: 'OUTSTANDING',
      from: null,
      to: null,
      label: 'All outstanding',
    };
  if ('from' in input)
    return {
      kind: 'RANGE',
      from: input.from,
      to: input.to,
      label: `${day(input.from)} to ${day(input.to)}`,
    };
  const year = Number(
    ('month' in input ? input.month : input.quarter).slice(0, 4),
  );
  const month =
    'month' in input
      ? Number(input.month.slice(5)) - 1
      : (Number(input.quarter.slice(-1)) - 1) * 3;
  const from = new Date(Date.UTC(year, month, 1));
  const to = new Date(Date.UTC(year, month + ('month' in input ? 1 : 3), 0));
  return {
    kind: 'month' in input ? 'MONTH' : 'QUARTER',
    from,
    to,
    label: 'month' in input ? input.month : input.quarter,
  };
}
export const day = (d: Date) => d.toISOString().slice(0, 10);
export function reportPeriodLabel(r: {
  periodKind: string;
  periodFrom: Date | null;
  periodTo: Date | null;
}) {
  return r.periodFrom && r.periodTo
    ? `${day(r.periodFrom)} to ${day(r.periodTo)}`
    : r.periodKind === 'ENTRIES'
      ? 'Selected entries'
      : 'All outstanding';
}
export interface ReportLine {
  type: 'ENTRY' | 'ADJUSTMENT';
  id: string;
  entryId: string;
  tripNumber: string | null;
  invoiceNumber: string;
  legs: string;
  paymentDate: string;
  paymentAmount: number;
  taxable: number;
  fet: number;
  rate: number;
  kind: string | null;
  effectiveDate: string | null;
  reason: string | null;
}
type Figure = number | { toString(): string };
export interface ReportEntry {
  id: string;
  exempt?: boolean;
  deletedAt?: Date | null;
  paidAt: Date;
  dueDate: Date;
  reportedAt: Date | null;
  paymentAmount: Figure;
  taxableAmount: Figure;
  fetAmount: Figure;
  fetRate: Figure;
  invoice: { reference: number; createdAt: Date };
  trip: {
    reference: number;
    legs: {
      departureDate: Date | null;
      departureTime: string | null;
      originAirport: { icao: string | null; name: string };
      destinationAirport: { icao: string | null; name: string };
    }[];
  } | null;
  adjustments: {
    id: string;
    kind: string;
    effectiveDate: Date;
    reportedAt: Date | null;
    taxableDelta: Figure;
    fetDelta: Figure;
    reason: string;
  }[];
}
/** Explicit allowlist: no client fields can enter a snapshot or exported row. */
export function snapshotLines(entries: ReportEntry[]): ReportLine[] {
  return entries.flatMap((e) => {
    const shared = {
      entryId: e.id,
      tripNumber: e.trip ? `TJ-${e.trip.reference}` : null,
      invoiceNumber: invoiceNumber(e.invoice.reference, e.invoice.createdAt),
      legs:
        e.trip?.legs
          .map(
            (l) =>
              `${l.departureDate ? day(l.departureDate) : 'Not on file'} ${l.departureTime ?? ''} ${l.originAirport.icao ?? l.originAirport.name} → ${l.destinationAirport.icao ?? l.destinationAirport.name}`,
          )
          .join('; ') ?? '',
      paymentDate: day(effectiveFetDates(e).paidAt),
      paymentAmount: Number(e.paymentAmount),
      rate: Number(e.fetRate),
    };
    const lines: ReportLine[] =
      e.reportedAt || e.exempt || e.deletedAt
        ? []
        : [
            {
              ...shared,
              type: 'ENTRY',
              id: e.id,
              taxable: Number(e.taxableAmount),
              fet: Number(e.fetAmount),
              kind: null,
              effectiveDate: null,
              reason: null,
            },
          ];
    for (const a of e.adjustments.filter((a) => !a.reportedAt))
      lines.push({
        ...shared,
        type: 'ADJUSTMENT',
        id: a.id,
        taxable: Number(a.taxableDelta),
        fet: Number(a.fetDelta),
        kind: a.kind,
        effectiveDate: day(a.effectiveDate),
        reason: a.reason,
      });
    return lines;
  });
}
export function reportTotals(lines: ReportLine[]) {
  return {
    taxableTotal: fromCents(
      lines.reduce((sum, l) => sum + toCents(l.taxable), 0),
    ),
    fetTotal: fromCents(lines.reduce((sum, l) => sum + toCents(l.fet), 0)),
    entryCount: new Set(lines.map((l) => l.entryId)).size,
  };
}
