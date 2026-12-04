import type { Prisma } from '../../generated/prisma/client.js';
import { CommissionStatus } from '../../generated/prisma/enums.js';
import { commissionValue, commissionsCents } from './commissions.amounts.js';

/**
 * The owner lookup for Tribeca's net profit (A1, B14a): per trip, the cents
 * sum of its live, non-cancelled commissions, valued against the profit the
 * caller already computed. One query for any number of trips. A trip whose
 * commissions include one that cannot be valued (a share of an unknown
 * profit) sums to null; a trip with none sums to 0.
 *
 * A function, not a service method, so Trips can call it with the profits it
 * has just priced without an import cycle; `CommissionsService.valuesByTrip`
 * is the same lookup for callers that have no profits to hand.
 */
export async function commissionCentsByTrip(
  db: Prisma.TransactionClient,
  profits: ReadonlyMap<string, number | null>,
): Promise<Map<string, number | null>> {
  const ids = [...profits.keys()];
  const result = new Map<string, number | null>(ids.map((id) => [id, 0]));
  if (!ids.length) return result;
  const rows = await db.commission.findMany({
    where: { tripId: { in: ids }, deletedAt: null, status: { not: CommissionStatus.CANCELLED } },
    select: { sharePercent: true, tripId: true, status: true, basis: true, percentage: true, amount: true, finalAmount: true, managementFeePercent: true },
  });
  const byTrip = new Map<string, { status: CommissionStatus; value: number | null }[]>();
  for (const row of rows) {
    const list = byTrip.get(row.tripId) ?? [];
    list.push({ status: row.status, value: commissionValue(row, profits.get(row.tripId) ?? null) });
    byTrip.set(row.tripId, list);
  }
  for (const [id, list] of byTrip) result.set(id, commissionsCents(list));
  return result;
}
