import { toCents, fromCents } from '../../common/money/cents.js';
import { CommissionBasis, CommissionStatus } from '../../generated/prisma/enums.js';

/**
 * What a commission is worth — as pure functions, for the same reason the
 * credit ledger's arithmetic is: a commission off by a cent, or one that
 * silently reads as $0 because the trip's cost was not in yet, looks right
 * until somebody is paid the wrong amount.
 *
 * Nothing computed here is stored. The estimate follows the trip's profit,
 * which is itself computed on every read from the trip's own inputs, so an
 * edited operator cost moves the commission with it.
 */

type Money = { toString(): string } | number | null;

export interface CommissionTerms {
  sharePercent?: Money;
  basis: CommissionBasis;
  /** Percent of profit, 0–100. Read only for PERCENT_OF_PROFIT. */
  percentage: Money;
  /** The fee or the agreed figure. Read for FLAT_FEE and CUSTOM. */
  amount: Money;
  /** What was actually settled, once it is. */
  finalAmount: Money;
  /**
   * B14a: the share of profit Tribeca keeps before the broker's percentage
   * is applied, 0–100. Null is none. Read only for PERCENT_OF_PROFIT.
   */
  managementFeePercent: Money;
}

/**
 * The management fee Tribeca keeps off a trip's profit, in cents — or null
 * when the profit is unknown. A loss carries no fee. Zero when the row has no
 * fee or is not a share of profit.
 */
function feeCents(terms: Pick<CommissionTerms, 'basis' | 'managementFeePercent'>, profitCents: number): number {
  if (terms.basis !== CommissionBasis.PERCENT_OF_PROFIT || terms.managementFeePercent === null) return 0;
  return Math.round((Math.max(0, profitCents) * toCents(terms.managementFeePercent)) / 10_000);
}

/** The management fee as money (the amount Tribeca keeps), null while profit is unknown. */
export function managementFee(terms: Pick<CommissionTerms, 'basis' | 'managementFeePercent'>, profit: number | null): number | null {
  if (profit === null) return null;
  return fromCents(feeCents(terms, toCents(profit)));
}

/** Keep the product exact until the single final cent rounding. */
function sharedCents(base: number, percentage: number, share: number): number {
  return Number((BigInt(base) * BigInt(percentage) * BigInt(share) + 50_000_000n) / 100_000_000n);
}

/**
 * The working estimate, or null when it cannot be known.
 *
 * A share of profit needs the profit, and a trip without an operator cost has
 * none yet — that is null, never $0, which is a figure somebody would read to
 * an agent down the phone. A flat fee or a custom amount is simply itself.
 */
export function estimateCommission(terms: CommissionTerms, grossProfit: number | null): number | null {
  if (terms.basis === CommissionBasis.PERCENT_OF_PROFIT) {
    if (grossProfit === null || terms.percentage === null) return null;
    // Profit in cents × percentage in hundredths-of-a-percent, rounded once,
    // at the end. A loss-making trip earns no commission rather than a
    // negative one. The management fee (B14a) comes off first: the broker's
    // percentage applies to what is left.
    const profitCents = Math.max(0, toCents(grossProfit));
    const base = profitCents - feeCents(terms, profitCents);
    const basisPoints = toCents(terms.percentage);
    return fromCents(sharedCents(base, basisPoints, toCents(terms.sharePercent ?? 100)));
  }
  return terms.amount === null ? null : fromCents(sharedCents(toCents(terms.amount), 10_000, toCents(terms.sharePercent ?? 100)));
}

/** The figure that counts: the settled one when there is one, the estimate until then. */
export function commissionValue(terms: CommissionTerms, grossProfit: number | null): number | null {
  if (terms.finalAmount !== null) return fromCents(toCents(terms.finalAmount));
  return estimateCommission(terms, grossProfit);
}

/**
 * What the terms are missing, as a message — or null when they are complete.
 * The basis decides which figure it needs; the other must be absent, so a row
 * never carries a rate it does not use.
 */
export function termsProblem(
  terms: Pick<CommissionTerms, 'basis' | 'percentage' | 'amount'> & { managementFeePercent?: Money },
): string | null {
  if (terms.basis !== CommissionBasis.PERCENT_OF_PROFIT && terms.managementFeePercent != null) {
    return 'A management fee applies only to a percentage-of-profit commission.';
  }
  if (terms.basis === CommissionBasis.PERCENT_OF_PROFIT) {
    if (terms.percentage === null) return 'A percentage-of-profit commission needs its percentage.';
    if (terms.amount !== null) return 'A percentage-of-profit commission takes a percentage, not an amount.';
    return null;
  }
  if (terms.amount === null) {
    return terms.basis === CommissionBasis.FLAT_FEE
      ? 'A flat-fee commission needs its amount.'
      : 'A custom commission needs its amount.';
  }
  if (terms.percentage !== null) return 'A flat or custom commission takes an amount, not a percentage.';
  return null;
}

export interface Tally {
  pending: number;
  earned: number;
  paid: number;
  /** Rows whose value could not be known (a share of an unknown profit). */
  unvalued: number;
  count: number;
}

/**
 * Sums a set of commissions by status, in cents. Cancelled rows are counted
 * in nothing — a cancelled commission is not owed, pending or paid.
 */
export function tally(rows: { status: CommissionStatus; value: number | null }[]): Tally {
  const cents = { pending: 0, earned: 0, paid: 0 };
  let unvalued = 0;
  let count = 0;
  for (const row of rows) {
    if (row.status === CommissionStatus.CANCELLED) continue;
    count += 1;
    if (row.value === null) {
      unvalued += 1;
      continue;
    }
    const value = toCents(row.value);
    if (row.status === CommissionStatus.PENDING) cents.pending += value;
    else if (row.status === CommissionStatus.EARNED) cents.earned += value;
    else if (row.status === CommissionStatus.PAID) cents.paid += value;
  }
  return {
    pending: fromCents(cents.pending),
    earned: fromCents(cents.earned),
    paid: fromCents(cents.paid),
    unvalued,
    count,
  };
}

/**
 * Tribeca's net profit (A1): the trip's profit after included expenses, less
 * every live, non-cancelled commission on it, in cents. Null when either is
 * unknown — a share of an unknown profit makes the commissions unknown too.
 */
export function netProfit(profit: number | null, commissionsCents: number | null): number | null {
  if (profit === null || commissionsCents === null) return null;
  return fromCents(toCents(profit) - commissionsCents);
}

/** The cents sum of commission values; null as soon as one is unknown. Cancelled rows count nothing. */
export function commissionsCents(rows: { status: CommissionStatus; value: number | null }[]): number | null {
  let cents = 0;
  for (const row of rows) {
    if (row.status === CommissionStatus.CANCELLED) continue;
    if (row.value === null) return null;
    cents += toCents(row.value);
  }
  return cents;
}
