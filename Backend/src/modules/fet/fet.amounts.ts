import { fromCents, toCents } from '../../common/money/cents.js';

type Money = { toString(): string } | number;
/** Proportional allocation, with the settling payment taking the exact remainder. */
export function allocateFet(
  payment: Money,
  invoiceAmount: Money,
  invoiceFet: Money,
  otherPaid = 0,
  otherFet = 0,
) {
  const amount = toCents(payment);
  const tax = toCents(invoiceFet);
  const total = toCents(invoiceAmount) + tax;
  const fet =
    tax <= 0 || total <= 0
      ? 0
      : otherPaid + amount >= total
        ? tax - otherFet
        : Number(
            (BigInt(amount) * BigInt(tax) + BigInt(Math.floor(total / 2))) /
              BigInt(total),
          );
  return {
    paymentAmount: fromCents(amount),
    taxableAmount: fromCents(amount - fet),
    fetAmount: fromCents(fet),
  };
}

export type FetFigure = {
  paidAt: Date;
  dueDate: Date;
  fetAmount: Money;
  exempt: boolean;
  reportedAt: Date | null;
  irsPaymentId: string | null;
  adjustments: {
    fetDelta: Money;
    taxableDelta?: Money;
    kind?: string;
    effectiveDate?: Date;
    deletedAt?: Date | null;
  }[];
};
export function netFet(
  row: Pick<FetFigure, 'fetAmount' | 'adjustments'>,
): number {
  return (
    toCents(row.fetAmount) +
    row.adjustments.reduce(
      (sum, a) => (a.deletedAt ? sum : sum + toCents(a.fetDelta)),
      0,
    )
  );
}
export const STAGES = [
  'UPCOMING',
  'DUE_SOON',
  'READY',
  'SENT',
  'EXEMPT',
] as const;
/** Snapshot dates remain immutable; date corrections move the effective collection
 * date and preserve its original deadline interval. */
export function effectiveFetDates(row: {
  paidAt: Date;
  dueDate: Date;
  adjustments?: {
    kind?: string;
    effectiveDate?: Date;
    deletedAt?: Date | null;
  }[];
}) {
  const paidAt =
    [...(row.adjustments ?? [])]
      .reverse()
      .find((a) => !a.deletedAt && a.kind === 'PAYMENT_DATE')?.effectiveDate ??
    row.paidAt;
  return {
    paidAt,
    dueDate: new Date(
      paidAt.getTime() + row.dueDate.getTime() - row.paidAt.getTime(),
    ),
  };
}
export function fetStage(
  row: Pick<FetFigure, 'exempt' | 'reportedAt' | 'dueDate'> &
    Partial<Pick<FetFigure, 'paidAt' | 'adjustments'>>,
  today: Date,
  warning: number,
) {
  if (row.exempt) return 'EXEMPT';
  if (row.reportedAt) return 'SENT';
  const dueDate = row.paidAt
    ? effectiveFetDates({ ...row, paidAt: row.paidAt }).dueDate
    : row.dueDate;
  const days = Math.round((dueDate.getTime() - today.getTime()) / 86_400_000);
  return days <= 0 ? 'READY' : days <= warning ? 'DUE_SOON' : 'UPCOMING';
}
/** Calendar payment dates are UTC-midnight dates, never shifted by the host zone. */
export function tally(
  rows: FetFigure[],
  today: Date,
  warning: number,
  period: 'month' | 'quarter',
) {
  const buckets = new Map<
    string,
    {
      collected: number;
      pending: number;
      ready: number;
      sent: number;
      outstanding: number;
      count: number;
    }
  >();
  for (const row of rows) {
    if (row.exempt) continue;
    const paidAt = effectiveFetDates(row).paidAt;
    const year = paidAt.getUTCFullYear(),
      month = paidAt.getUTCMonth();
    const key =
      period === 'month'
        ? `${year}-${String(month + 1).padStart(2, '0')}`
        : `${year}-Q${Math.floor(month / 3) + 1}`;
    const b = buckets.get(key) ?? {
      collected: 0,
      pending: 0,
      ready: 0,
      sent: 0,
      outstanding: 0,
      count: 0,
    };
    const fet = netFet(row);
    b.collected += fet;
    b.count++;
    if (!row.reportedAt) b.pending += fet;
    if (fetStage(row, today, warning) === 'READY') b.ready += fet;
    if (row.reportedAt) b.sent += fet;
    if (!row.irsPaymentId) b.outstanding += fet;
    buckets.set(key, b);
  }
  return [...buckets]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([period, b]) => ({
      period,
      count: b.count,
      collected: fromCents(b.collected),
      pending: fromCents(b.pending),
      ready: fromCents(b.ready),
      sent: fromCents(b.sent),
      outstanding: fromCents(b.outstanding),
    }));
}

export function fetDigests(rows: FetFigure[], today: Date, warning: number) {
  const groups = {
    DUE_SOON: [] as FetFigure[],
    DUE: [] as FetFigure[],
    OVERDUE: [] as FetFigure[],
  };
  for (const row of rows) {
    if (row.exempt || row.reportedAt) continue;
    const days = Math.round(
      (effectiveFetDates(row).dueDate.getTime() - today.getTime()) / 86_400_000,
    );
    if (days < 0) groups.OVERDUE.push(row);
    else if (days === 0) groups.DUE.push(row);
    else if (days === warning) groups.DUE_SOON.push(row);
  }
  return Object.entries(groups)
    .filter(([, entries]) => entries.length)
    .map(([stage, entries]) => ({
      stage,
      count: entries.length,
      amount: fromCents(entries.reduce((sum, row) => sum + netFet(row), 0)),
    }));
}
