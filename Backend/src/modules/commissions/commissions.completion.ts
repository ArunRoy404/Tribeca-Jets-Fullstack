import type { Prisma } from '../../generated/prisma/client.js';
import { CommissionStatus } from '../../generated/prisma/enums.js';
import { commissionValue } from './commissions.amounts.js';
import type { TripPricingRow } from '../trips/trips.figures.js';
import type { PricedQuote } from '../quotes/quotes.pricing.js';

/** Owned by commissions; both trip completion paths share their transaction with it. */
export async function earnOnTripCompletion(tx: Prisma.TransactionClient, tripId: string, actorId: string, priceTrips: (rows: (TripPricingRow & { id: string })[]) => Promise<{ id:string; figures:PricedQuote | null }[]>): Promise<void> {
  const pending = await tx.commission.findMany({
    where: { tripId, deletedAt: null, status: CommissionStatus.PENDING },
    select: {
      id: true, basis: true, percentage: true, amount: true, finalAmount: true, managementFeePercent: true,
      trip: { select: { id: true, reference: true, basePrice: true, fetEnabled: true, fetIncluded: true, fetRate: true, operatorCost: true, lineItems: true } },
    },
  });
  const profits = new Map((await priceTrips(pending.map(row => row.trip))).map(row => [row.id,row.figures?.profit ?? null]));
  for (const row of pending) {
    // Conditional update makes concurrent completion attempts earn and audit once.
    const changed = await tx.commission.updateMany({
      where: { id: row.id, deletedAt: null, status: CommissionStatus.PENDING },
      data: { status: CommissionStatus.EARNED, updatedById: actorId },
    });
    if (!changed.count) continue;
    await tx.auditLog.create({ data: {
      actorId, action: 'commission.earned', entityType: 'Commission', entityId: row.id,
      metadata: { tripReference: row.trip.reference, amount: commissionValue(row, profits.get(row.trip.id) ?? null) },
    } });
  }
}
