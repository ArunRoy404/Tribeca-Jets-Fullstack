import type { Prisma } from '../../generated/prisma/client.js';
import { toCents, fromCents, rateCents } from '../../common/money/cents.js';

/**
 * One extra on an offer, as stored in `Quote.lineItems`.
 *
 * `included: true` with no amount is the "Included" a quote prints — a line
 * the client sees with no money against it.
 */
export type QuoteLineItem = {
  label: string;
  amount: number | null;
  included: boolean;
};

export type PricingInputs = {
  basePrice: Prisma.Decimal | number;
  fetEnabled: boolean;
  fetIncluded?: boolean;
  fetRate: Prisma.Decimal | number;
  operatorCost: Prisma.Decimal | number | null;
  lineItems: unknown;
};

export type PricedQuote = {
  charterRevenue: number;
  taxableBase: number;
  creditApplied: number;
  amountDue: number;
  creditBeforeFet: number;
  creditAfterFet: number;
  basePrice: number;
  fetRate: number;
  fetAmount: number;
  extrasTotal: number;
  totalPrice: number;
  operatorCost: number | null;
  grossProfit: number | null;
  expensesIncluded: number;
  expensesExcluded: number;
  profit: number | null;
  marginPercentage: number | null;
  lineItems: QuoteLineItem[];
};

/** Money to the cent. `Math.round` alone leaves 0.1 + 0.2 showing up. */
const cents = (value: number) => Math.round(value * 100) / 100;

const toNumber = (value: Prisma.Decimal | number | null): number | null =>
  value === null ? null : Number(value);

/**
 * `Quote.lineItems` is JSON, so it is untrusted at the boundary even though
 * the DTO validated it on the way in — a column read back can hold whatever a
 * past migration or a direct write put there. Anything that is not a usable
 * line is dropped rather than allowed to poison a total.
 */
export function readLineItems(raw: unknown): QuoteLineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    const label = typeof item.label === 'string' ? item.label : null;
    if (!label) return [];
    const amount =
      typeof item.amount === 'number' && Number.isFinite(item.amount)
        ? item.amount
        : null;
    return [{ label, amount, included: item.included === true }];
  });
}

/**
 * Every figure on a quote that is not typed by a person.
 *
 * **Nothing here is stored on the quote.** The columns hold only what someone
 * entered — base price, whether tax applies and at what rate, what the
 * operator charges, the extras — and this runs on every read. A stored total
 * beside its own parts is the classic accounting bug: the day an edit moves
 * the base price and the total does not follow, the quote contradicts itself
 * and nothing on screen says which half is right.
 *
 * The one place frozen figures *are* needed — "what exactly did the client see
 * on the 9th?" — is `QuoteVersion`, which snapshots this whole result each time
 * the money moves.
 *
 * **FET is charged on the base charter price only.** US Federal Excise Tax
 * applies to amounts paid for taxable air transportation, which is the charter
 * itself; catering and ground transportation are not that. Charging it across
 * the extras too would overstate the tax on every quote with catering on it,
 * and the client pays that difference.
 */
export type TripCredits = { beforeFet: number; afterFet: number }; // integer cents
export type TripExpenses = { includedCents: number; excludedCents?: number };
export function priceQuote(row: PricingInputs, credits: TripCredits = { beforeFet: 0, afterFet: 0 }, expenses: TripExpenses = { includedCents: 0 }): PricedQuote {
  const basePrice = Number(row.basePrice);
  const fetRate = Number(row.fetRate);
  const operatorCost = toNumber(row.operatorCost);
  const lineItems = readLineItems(row.lineItems);

  const taxable = Math.max(0, toCents(basePrice) - credits.beforeFet);
  const units = BigInt(Math.round(fetRate * 100000));
  const extracted = Number((BigInt(taxable) * units + (100000n + units) / 2n) / (100000n + units));
  const fetAmount = row.fetEnabled ? fromCents(row.fetIncluded ? extracted : rateCents(taxable, row.fetRate)) : 0;
  const extrasTotal = fromCents(lineItems.reduce((sum, item) => sum + toCents(item.amount), 0));
  const totalPrice = fromCents(toCents(basePrice) + (row.fetIncluded ? 0 : toCents(fetAmount)) + toCents(extrasTotal));
  const charterRevenue = fromCents(toCents(basePrice) - (row.fetIncluded ? toCents(fetAmount) : 0) + toCents(extrasTotal));
  // Credit is money already paid to Tribeca, not a discount. Profit stays unchanged
  // (Ari Q3; assumption pending Anthony's confirmation).
  const creditApplied = fromCents(credits.beforeFet + credits.afterFet);

  /**
   * Null, not zero, when the operator's price is not in yet. A margin of "we
   * do not know" must never render as 100% profit — that is a number a broker
   * would quote against.
   */
  const grossProfit =
    operatorCost === null ? null : fromCents(toCents(charterRevenue) - toCents(operatorCost));

  const expensesIncluded = fromCents(expenses.includedCents);
  const expensesExcluded = fromCents(expenses.excludedCents ?? 0);
  const profit = grossProfit === null ? null : fromCents(toCents(grossProfit) - expenses.includedCents);
  const marginPercentage =
    profit === null || charterRevenue === 0
      ? null
      : Math.round((profit / charterRevenue) * 1000) / 10;

  return {
    charterRevenue,
    taxableBase: fromCents(taxable),
    creditApplied,
    amountDue: fromCents(toCents(totalPrice) - credits.beforeFet - credits.afterFet),
    creditBeforeFet: fromCents(credits.beforeFet),
    creditAfterFet: fromCents(credits.afterFet),
    basePrice,
    fetRate,
    fetAmount,
    extrasTotal,
    totalPrice,
    operatorCost,
    grossProfit,
    expensesIncluded,
    expensesExcluded,
    profit,
    marginPercentage,
    lineItems,
  };
}

/**
 * The base price that puts a markup on top of what the operator charges —
 * client adjustment #6's "suggested price" selector.
 *
 * `markupRate` is a rate like `fetRate` — 0.15, not 15 — applied to the
 * operator's cost: a $65,000 charter at 15% suggests $74,750. It suggests the
 * *base* price only; FET and the extras are then added by `priceQuote` exactly
 * as for a price the broker typed, so a suggestion and a saved quote can never
 * disagree about the total.
 *
 * Nothing here is stored. The broker picks a suggestion and it becomes the
 * base price they submit — the percentage is a way to arrive at a number, not
 * a second fact about the quote to keep in step with the first.
 */
export function suggestBasePrice(operatorCost: number, markupRate: number): number {
  return cents(operatorCost * (1 + markupRate));
}

/** Check the final offer, including FET and extras, in integer cents. */
export function depositWithinTotal(deposit: Prisma.Decimal | number | null | undefined, totalPrice: number): boolean {
  return deposit == null || toCents(deposit) <= toCents(totalPrice);
}

/** The fields whose change means the offer is a new version of itself. */
export const PRICED_FIELDS = [
  'basePrice',
  'fetEnabled',
  'fetIncluded',
  'fetRate',
  'operatorCost',
  'lineItems',
] as const;
