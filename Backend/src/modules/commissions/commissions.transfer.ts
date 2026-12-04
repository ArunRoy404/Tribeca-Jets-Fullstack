import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { CommissionBasis, CommissionChangeKind, CommissionRecipientType, CommissionStatus, TripCommissionMode } from '../../generated/prisma/enums.js';
import { fromCents, toCents } from '../../common/money/cents.js';
import { percentFor, rateOn } from './commissions.rates.js';
import type { DirectTransferInput } from '../trips/dto/trip-transfer.dto.js';

/** Called with the trip locked, inside its transfer transaction. */
export async function transferCommissions(tx: Prisma.TransactionClient, trip: {
  id: string; leadOrigin: import('../../generated/prisma/enums.js').LeadOrigin | null;
}, toBrokerId: string, commission: DirectTransferInput['commission'], actorId: string,
bookingDay: Date, today: Date, reason: string) {
  const rows = await tx.commission.findMany({
    where: { tripId: trip.id, deletedAt: null, recipientType: CommissionRecipientType.BROKER,
      rateId: { not: null }, status: { notIn: [CommissionStatus.PAID, CommissionStatus.CANCELLED] } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  if (!rows.length) return ['No unpaid automatic broker commission to transfer.'];
  if (commission.mode === TripCommissionMode.KEEP) return [];
  const warnings: string[] = [];
  const snapshot = (row: typeof rows[number]) => ({
    recipientUserId: row.recipientUserId, brokerId: row.brokerId,
    basis: row.basis, amount: row.amount === null ? null : fromCents(toCents(row.amount)),
    finalAmount: row.finalAmount === null ? null : fromCents(toCents(row.finalAmount)),
    overridden: row.overridden, status: row.status,
    percentage: row.percentage === null ? null : fromCents(toCents(row.percentage)),
    managementFeePercent: row.managementFeePercent === null ? null : fromCents(toCents(row.managementFeePercent)),
    sharePercent: fromCents(toCents(row.sharePercent)),
  });
  const termsFor = async (brokerId: string, source: typeof rows[number], keepOverride: boolean) => {
    if (keepOverride && source.overridden) return {};
    const rate = rateOn(await tx.brokerCommissionRate.findMany({ where: { brokerId, effectiveFrom: { lte: bookingDay } } }), bookingDay);
    if (!rate || !trip.leadOrigin) {
      warnings.push(`No booking-date rate or lead origin for broker ${brokerId}; copied commission terms retained.`);
      return {};
    }
    return { basis: CommissionBasis.PERCENT_OF_PROFIT, amount: null, percentage: percentFor(rate, trip.leadOrigin), managementFeePercent: rate.managementFeePercent,
      rateId: rate.id, leadOrigin: trip.leadOrigin };
  };
  const history = async (before: ReturnType<typeof snapshot> | null, row: typeof rows[number]) => {
    const recipientName = async (id: string | null | undefined) => {
      if (!id) return null;
      const person = await tx.user.findUnique({ where: { id }, select: { firstName: true, lastName: true } });
      return person ? `${person.firstName} ${person.lastName}` : null;
    };
    const beforeName = await recipientName(before?.recipientUserId);
    const afterName = await recipientName(row.recipientUserId);
    await tx.commissionChange.create({ data: {
      kind: commission.mode === TripCommissionMode.SPLIT ? CommissionChangeKind.SPLIT : CommissionChangeKind.TRANSFER,
      commissionId: row.id, tripId: trip.id, brokerId: row.brokerId,
      before: before ? { ...before, recipient: beforeName } : {}, after: { ...snapshot(row), recipient: afterName }, reason, effectiveDate: today, createdById: actorId,
    } });
  };
  if (commission.mode === TripCommissionMode.FOLLOW) {
    for (const row of rows) {
      const updated = await tx.commission.update({ where: { id: row.id }, data: {
        recipientUserId: toBrokerId, brokerId: toBrokerId,
        ...await termsFor(toBrokerId, row, true), updatedById: actorId,
      } });
      await history(snapshot(row), updated);
    }
  } else {
    const split = commission.split!;
    // Replacing an existing split must also account for settled shares.
    const paid = await tx.commission.findMany({ where: { tripId: trip.id, deletedAt: null,
      recipientType: CommissionRecipientType.BROKER, rateId: { not: null }, status: CommissionStatus.PAID }, select: { id: true } });
    if (paid.length) throw new BadRequestException('This trip has paid broker shares. Record a correction in Commissions.');
    const source = rows[0];
    for (const [index, entry] of split.entries()) {
      const terms = await termsFor(entry.brokerId, source, false);
      const data = { recipientUserId: entry.brokerId, brokerId: entry.brokerId, sharePercent: entry.sharePercent,
        percentage: source.percentage, managementFeePercent: source.managementFeePercent,
        leadOrigin: source.leadOrigin, rateId: source.rateId, basis: source.basis, amount: source.amount, ...terms, finalAmount: null, overridden: false, updatedById: actorId };
      const row = index < rows.length
        ? await tx.commission.update({ where: { id: rows[index].id }, data })
        : await tx.commission.create({ data: { ...data, tripId: trip.id, recipientType: CommissionRecipientType.BROKER,
          status: source.status, createdById: actorId } });
      await history(index < rows.length ? snapshot(rows[index]) : null, row);
    }
    // Surplus rows from a previous split are closed, preserving their history.
    for (const row of rows.slice(split.length)) {
      await tx.commission.update({ where: { id: row.id }, data: { status: CommissionStatus.CANCELLED, updatedById: actorId } });
      await tx.commissionChange.create({ data: { kind: CommissionChangeKind.SPLIT, commissionId: row.id,
        tripId: trip.id, brokerId: row.brokerId, before: snapshot(row), after: { status: CommissionStatus.CANCELLED },
        reason, effectiveDate: today, createdById: actorId } });
    }
  }
  return warnings;
}
