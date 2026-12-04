import type { Prisma } from '../../generated/prisma/client.js';
import {
  CommissionBasis,
  CommissionChangeKind,
  CommissionRecipientType,
  CommissionStatus,
  LeadOrigin,
} from '../../generated/prisma/enums.js';
import { fromCents, toCents } from '../../common/money/cents.js';
import { percentFor, rateOn } from './commissions.rates.js';

/**
 * The automatic broker commission (Ari A1, B14a), owned by commissions and
 * run inside the trip's own transaction — like `earnOnTripCompletion` — so a
 * booking and its commission are written together or not at all. Plain
 * functions taking the transaction, because Trips cannot inject this module's
 * service without an import cycle.
 */

const percent = (value: { toString(): string } | null) => (value === null ? null : fromCents(toCents(value)));

export interface BookingTrip {
  id: string;
  reference: number;
  brokerId: string | null;
  leadOrigin: LeadOrigin | null;
}

/**
 * Raises the trip's broker commission from the rate in force on the booking
 * day, copying the percentage for its lead origin and the management fee.
 * Raises nothing — never a guessed rate — without a broker, a lead origin or
 * a rate on that day; the desk then adds one by hand, as before. Never twice:
 * the trip row is locked and an existing live rate-copied broker row wins.
 * Returns the new commission's id, or null.
 */
export async function raiseForBooking(
  tx: Prisma.TransactionClient,
  trip: BookingTrip,
  actorId: string,
  bookingDay: Date,
): Promise<string | null> {
  if (!trip.brokerId || !trip.leadOrigin) return null;
  await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${trip.id}::uuid FOR UPDATE`;
  const existing = await tx.commission.findFirst({
    where: { tripId: trip.id, deletedAt: null, recipientType: CommissionRecipientType.BROKER, rateId: { not: null } },
    select: { id: true },
  });
  if (existing) return null;

  const rows = await tx.brokerCommissionRate.findMany({
    where: { brokerId: trip.brokerId, effectiveFrom: { lte: bookingDay } },
    select: { id: true, effectiveFrom: true, createdAt: true, ownLeadPercent: true, tribecaLeadPercent: true, managementFeePercent: true },
  });
  const rate = rateOn(rows, bookingDay);
  if (!rate) return null;

  const created = await tx.commission.create({
    data: {
      tripId: trip.id,
      recipientType: CommissionRecipientType.BROKER,
      recipientUserId: trip.brokerId,
      brokerId: trip.brokerId,
      basis: CommissionBasis.PERCENT_OF_PROFIT,
      percentage: percentFor(rate, trip.leadOrigin),
      managementFeePercent: rate.managementFeePercent,
      leadOrigin: trip.leadOrigin,
      rateId: rate.id,
      overridden: false,
      status: CommissionStatus.PENDING,
      createdById: actorId,
      updatedById: actorId,
    },
    select: { id: true, reference: true },
  });
  await tx.auditLog.create({
    data: {
      actorId,
      action: 'commission.raised_for_booking',
      entityType: 'Commission',
      entityId: created.id,
      metadata: { reference: created.reference, tripReference: trip.reference, leadOrigin: trip.leadOrigin },
    },
  });
  return created.id;
}

export interface LeadOriginChange {
  trip: { id: string; reference: number; leadOrigin: LeadOrigin | null; assignedBrokerId: string | null };
  leadOrigin: LeadOrigin;
  reason: string;
  actorId: string;
  today: Date;
}

/**
 * Changes a booking's lead origin, in the caller's transaction. A PENDING,
 * not-overridden automatic commission is re-copied from the **same** rate row
 * for the new origin; an earned, paid or overridden one is left alone and the
 * answer says why. The history row records both.
 */
export async function changeLeadOrigin(tx: Prisma.TransactionClient, change: LeadOriginChange) {
  const { trip, leadOrigin, reason, actorId, today } = change;
  await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${trip.id}::uuid FOR UPDATE`;
  await tx.trip.update({ where: { id: trip.id }, data: { leadOrigin, updatedById: actorId } });

  const commissions = await tx.commission.findMany({
    where: { tripId: trip.id, deletedAt: null, recipientType: CommissionRecipientType.BROKER, rateId: { not: null } },
    select: {
      id: true, reference: true, status: true, overridden: true, percentage: true, brokerId: true,
      rate: { select: { ownLeadPercent: true, tribecaLeadPercent: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const unchanged: string[] = [];
  let anyRecopied = false;
  for (const commission of commissions.length ? commissions : [null]) {
    let commissionUnchanged: string | null = null;
    let recopied: { commissionId: string; percentageBefore: number | null; percentageAfter: number | null } | null = null;
    if (commission) {
      if (commission.status !== CommissionStatus.PENDING) {
        commissionUnchanged = `COM-${commission.reference} is ${commission.status.toLowerCase()}; its terms stay as they are.`;
      } else if (commission.overridden) {
        commissionUnchanged = `COM-${commission.reference} was overridden by hand; its terms stay as they are.`;
      } else if (commission.rate) {
        const next = percentFor(commission.rate, leadOrigin);
        recopied = { commissionId: commission.id, percentageBefore: percent(commission.percentage), percentageAfter: percent(next) };
        await tx.commission.update({
          where: { id: commission.id },
          data: { percentage: next, leadOrigin, updatedById: actorId },
        });
      }
    }

    if (commissionUnchanged) unchanged.push(commissionUnchanged);
    anyRecopied ||= recopied !== null;
    await tx.commissionChange.create({
      data: {
        kind: CommissionChangeKind.LEAD_ORIGIN,
        brokerId: commission?.brokerId ?? trip.assignedBrokerId,
        tripId: trip.id,
        commissionId: commission?.id ?? null,
        before: { leadOrigin: trip.leadOrigin, ...(recopied ? { percentage: recopied.percentageBefore } : {}) },
        after: { leadOrigin, ...(recopied ? { percentage: recopied.percentageAfter } : {}) },
        reason,
        effectiveDate: today,
        createdById: actorId,
      },
    });
  }
  await tx.auditLog.create({
    data: {
      actorId,
      action: 'trip.lead_origin_changed',
      entityType: 'Trip',
      entityId: trip.id,
      metadata: { reference: trip.reference, from: trip.leadOrigin, to: leadOrigin, commissionRecopied: anyRecopied },
    },
  });

  return {
    leadOrigin,
    commissionUnchanged: unchanged.length > 0,
    ...(unchanged.length ? { commissionUnchangedReason: unchanged.join(' ') } : {}),
  };
}
