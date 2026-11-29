/** Shared document value formatting; missing facts remain an em dash. */
export const DASH = '\u2014';

export interface PdfAirportSummary {
  icao?: string | null;
  iata?: string | null;
  name?: string | null;
  city?: string | null;
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatPdfDate(value: Date | string | null | undefined): string {
  if (!value) return DASH;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return DASH;
  return `${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export function formatPdfMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value)))
    return DASH;
  return `$${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPdfPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value)))
    return DASH;
  return `${Number(value).toFixed(1)}%`;
}

export function cleanText(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DASH;
}

export function personFullName(
  person:
    { firstName?: string | null; lastName?: string | null } | null | undefined,
): string {
  if (!person) return DASH;
  const full = `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
  return full || DASH;
}

export function clientDisplayName(
  client:
    | {
        firstName?: string | null;
        lastName?: string | null;
        companyName?: string | null;
      }
    | null
    | undefined,
): string {
  if (!client) return DASH;
  const name = `${client.firstName ?? ''} ${client.lastName ?? ''}`.trim();
  if (name && client.companyName) return `${name} (${client.companyName})`;
  return name || client.companyName || DASH;
}

export function airportCodeLabel(
  airport: PdfAirportSummary | null | undefined,
): string {
  if (!airport) return DASH;
  return airport.icao || airport.iata || DASH;
}

export function airportSubLabel(
  airport: PdfAirportSummary | null | undefined,
): string {
  if (!airport) return '';
  return [airport.city, airport.name].filter(Boolean).join(' \u00B7 ');
}
