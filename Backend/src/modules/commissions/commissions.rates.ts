import { LeadOrigin, LeadSource } from '../../generated/prisma/enums.js';

/**
 * Broker commission rates (Ari A1, B14a), as pure functions.
 *
 * Rates are append-only rows with an effective day. Which one applies on a
 * day is decided here and nowhere else — the rates screen, the automatic
 * commission at booking and a lead-origin change all ask the same question.
 */

export interface RateRow {
  effectiveFrom: Date;
  createdAt: Date;
}

/** A `@db.Date` as its calendar day, `YYYY-MM-DD`. */
export const dayKey = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The rate in force on `day`: the row with the greatest (effectiveFrom,
 * createdAt) whose effectiveFrom is on or before it. A second change for the
 * same day replaces the first — that is how a scheduled change is cancelled,
 * since nothing is ever deleted. Null before the broker's first rate.
 */
export function rateOn<T extends RateRow>(rows: readonly T[], day: Date): T | null {
  const target = dayKey(day);
  let best: T | null = null;
  for (const row of rows) {
    if (dayKey(row.effectiveFrom) > target) continue;
    if (
      !best ||
      row.effectiveFrom.getTime() > best.effectiveFrom.getTime() ||
      (row.effectiveFrom.getTime() === best.effectiveFrom.getTime() &&
        row.createdAt.getTime() > best.createdAt.getTime())
    ) {
      best = row;
    }
  }
  return best;
}

/**
 * Who generated a lead, from the client's lead source. This is our mapping,
 * stated to Ari (reply-to-ari.txt §2), not his: Tribeca's own channels —
 * the website, its Facebook groups, its referral partners — are Tribeca
 * leads; a broker's own contacts, travel agents they work with, and anything
 * else are the broker's. A booking's origin can be changed, with a reason, by
 * someone with Commissions · Set rates & overrides.
 */
export const LEAD_ORIGIN_BY_SOURCE: Record<LeadSource, LeadOrigin> = {
  [LeadSource.WEBSITE]: LeadOrigin.TRIBECA,
  [LeadSource.FACEBOOK_GROUP_1]: LeadOrigin.TRIBECA,
  [LeadSource.FACEBOOK_GROUP_2]: LeadOrigin.TRIBECA,
  [LeadSource.REFERRAL]: LeadOrigin.TRIBECA,
  [LeadSource.DIRECT]: LeadOrigin.BROKER,
  [LeadSource.TRAVEL_AGENT]: LeadOrigin.BROKER,
  [LeadSource.OTHER]: LeadOrigin.BROKER,
};

export function leadOriginFor(source: LeadSource | null | undefined): LeadOrigin | null {
  return source ? LEAD_ORIGIN_BY_SOURCE[source] ?? null : null;
}

/** The rate row's percentage for a lead origin. */
export function percentFor<T>(rate: { ownLeadPercent: T; tribecaLeadPercent: T }, origin: LeadOrigin): T {
  return origin === LeadOrigin.TRIBECA ? rate.tribecaLeadPercent : rate.ownLeadPercent;
}
