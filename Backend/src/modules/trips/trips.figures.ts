import { fromCents, toCents } from '../../common/money/cents.js';
import { priceQuote, type PricedQuote, type PricingInputs, type TripCredits, type TripExpenses } from '../quotes/quotes.pricing.js';

/** A trip's price inputs as stored; `basePrice` is null until it is priced. */
export type TripPricingRow = Omit<PricingInputs, 'basePrice'> & {
  basePrice: PricingInputs['basePrice'] | null;
};

/** A trip's computed figures, or null when it has no price yet. */
export function tripFigures(row: TripPricingRow, credits?: TripCredits, expenses?: TripExpenses): PricedQuote | null {
  return row.basePrice === null ? null : priceQuote({ ...row, basePrice: row.basePrice }, credits, expenses);
}

/** Unbilled value now; clamp each trip separately so legacy excess cannot offset another trip. */
export function uninvoicedCents(
  trips: readonly { id: string; totalPrice: number | null; amountDue?: number | null }[],
  invoiced: ReadonlyMap<string, number>,
): number {
  return trips.reduce((sum, trip) => trip.totalPrice === null ? sum :
    sum + Math.max(0, toCents(trip.amountDue ?? trip.totalPrice) - (invoiced.get(trip.id) ?? 0)), 0);
}

export interface TripTally {
  /** Every trip counted, priced or not. */
  tripCount: number;
  /** How many of them had a price — revenue is summed over these. */
  pricedCount: number;
  revenue: number;
  /** FET charged on those trips (not FET collected — that is a payment fact). */
  fet: number;
  /** Over the trips whose operator cost is known; `profitTripCount` says how many. */
  profit: number;
  expensesIncluded: number;
  expensesExcluded: number;
  profitTripCount: number;
  /** Profit over the revenue of the same trips, to one decimal; null with nothing to divide. */
  marginPercentage: number | null;
  /**
   * B14a (A1): commissions on the trips whose profit and commissions are both
   * known, and Tribeca's net profit on those same trips. Null when the caller
   * passed no commissions (or may not see them).
   */
  commissions: number | null;
  netProfit: number | null;
  netProfitTripCount: number;
}

/**
 * Sums a set of trips' figures in cents — the one copy of this arithmetic,
 * used by the dashboard's tiles and by every Reports figure, so the two can
 * never disagree about the same trips.
 *
 * Each figure is the trip's own computed one (`priceQuote`), never re-derived.
 * A trip with no price is counted but adds nothing; profit and margin cover
 * only trips whose operator cost is known, because a profit total silently
 * missing half the trips reads as a bad month.
 */
export function tallyTrips(
  figures: (PricedQuote | null)[],
  /** Per trip, aligned with `figures`: its commissions in cents, null when one is unknown (`commissionCentsByTrip`). */
  commissionCents?: (number | null | undefined)[],
): TripTally {
  let priced = 0;
  let revenue = 0;
  let fet = 0;
  let profit = 0;
  let expensesIncluded = 0;
  let expensesExcluded = 0;
  let profitRevenue = 0;
  let profitKnown = 0;
  let commissions = 0;
  let netProfit = 0;
  let netKnown = 0;

  figures.forEach((trip, index) => {
    if (!trip) return;
    priced += 1;
    const charterRevenue = toCents(trip.charterRevenue ?? (trip.basePrice + trip.extrasTotal));
    revenue += charterRevenue;
    fet += toCents(trip.fetAmount);
    expensesIncluded += toCents(trip.expensesIncluded);
    expensesExcluded += toCents(trip.expensesExcluded);
    if (trip.profit !== null) {
      profit += toCents(trip.profit);
      profitRevenue += charterRevenue;
      profitKnown += 1;
      const owed = commissionCents?.[index];
      if (owed !== undefined && owed !== null) {
        commissions += owed;
        netProfit += toCents(trip.profit) - owed;
        netKnown += 1;
      }
    }
  });

  return {
    tripCount: figures.length,
    pricedCount: priced,
    revenue: fromCents(revenue),
    fet: fromCents(fet),
    profit: fromCents(profit),
    expensesIncluded: fromCents(expensesIncluded),
    expensesExcluded: fromCents(expensesExcluded),
    profitTripCount: profitKnown,
    marginPercentage: profitRevenue > 0 ? Math.round((profit / profitRevenue) * 1000) / 10 : null,
    commissions: commissionCents ? fromCents(commissions) : null,
    netProfit: commissionCents ? fromCents(netProfit) : null,
    netProfitTripCount: netKnown,
  };
}
