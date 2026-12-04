import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TripsService } from './trips.service.js';
import { TripsController } from './trips.controller.js';
import { transferCommissions } from '../commissions/commissions.transfer.js';
import { estimateCommission } from '../commissions/commissions.amounts.js';
import { directTransferSchema, requestTransferSchema, declineTransferSchema, transferCommissionSchema } from './dto/trip-transfer.dto.js';
import { resolveAccess, Action, Module } from '../../common/authorization/access.js';
import { ACCESS_KEY } from '../../common/constants/auth.constants.js';
import { CommissionBasis, CommissionStatus, LeadOrigin, NotificationKind, TripStatus, TripTransferStatus, UserRole } from '../../generated/prisma/enums.js';

const day = new Date('2026-12-04T00:00:00Z');
const admin = { id: 'admin', email: 'admin@example.com', role: UserRole.ADMIN, access: resolveAccess(UserRole.ADMIN, null) };
const broker = { id: 'original', email: 'broker@example.com', role: UserRole.BROKER, access: resolveAccess(UserRole.BROKER, null) };
const trip = { id: 'trip', reference: 1048, assignedBrokerId: 'original', clientId: 'client', status: TripStatus.BOOKED as TripStatus,
  createdAt: day, leadOrigin: LeadOrigin.BROKER, departureDate: null, deletedAt: null };
const request = { id: 'request', tripId: 'trip', fromBrokerId: 'original', toBrokerId: 'receiver',
  createdById: 'original', note: 'Please cover this booking', status: TripTransferStatus.PENDING, decisionNote: null };
const source = { id: 'commission', tripId: 'trip', reference: 1, recipientType: 'BROKER', recipientUserId: 'original',
  brokerId: 'original', basis: CommissionBasis.PERCENT_OF_PROFIT, percentage: 30, managementFeePercent: 10,
  amount: null, finalAmount: null, sharePercent: 100, rateId: 'old-rate', overridden: false,
  status: CommissionStatus.PENDING, leadOrigin: LeadOrigin.BROKER, createdAt: day };
const rate = { id: 'new-rate', effectiveFrom: new Date('2026-12-01'), createdAt: day, ownLeadPercent: 40, tribecaLeadPercent: 25, managementFeePercent: 5 };

function fixture() {
  const row = { ...trip };
  const commissionRows = [{ ...source }];
  const tx = {
    $queryRaw: vi.fn(),
    trip: { findFirst: vi.fn().mockImplementation(() => ({ ...row })), findUniqueOrThrow: vi.fn().mockImplementation(() => ({ ...row })),
      update: vi.fn().mockImplementation(({ data }) => Object.assign(row, data)) },
    tripTransfer: { findFirst: vi.fn().mockResolvedValue({ ...request }), findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(1),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...request }),
      create: vi.fn().mockImplementation(({ data }) => ({ id: 'direct', ...data })),
      update: vi.fn().mockImplementation(({ data }) => ({ ...request, ...data })) },
    user: { findFirst: vi.fn().mockResolvedValue({ id: 'receiver' }), findUnique: vi.fn().mockResolvedValue({ firstName: 'Dana', lastName: 'West' }),
      findMany: vi.fn().mockResolvedValue([{ id: 'approver', role: UserRole.ADMIN, permissions: null }, { id: 'no-access', role: UserRole.ADMIN, permissions: {} }]) },
    brokerCommissionRate: { findMany: vi.fn().mockResolvedValue([rate]) },
    commission: { findFirst: vi.fn().mockResolvedValue(source), findMany: vi.fn().mockImplementation(({ where }) => where.status === CommissionStatus.PAID ? [] : commissionRows),
      update: vi.fn().mockImplementation(({ where, data }) => ({ ...commissionRows.find(row => row.id === where.id), ...data })),
      create: vi.fn().mockImplementation(({ data }) => ({ id: 'new-commission', ...data })) },
    commissionChange: { create: vi.fn() }, auditLog: { create: vi.fn() }, task: { create: vi.fn() }, client: { findUnique: vi.fn().mockResolvedValue(null) },
  };
  const db = { ...tx, $transaction: vi.fn(async (run: (db: typeof tx) => unknown) => run(tx)) };
  const notifications = { notify: vi.fn() };
  const clients = { assignBroker: vi.fn() };
  const service = new TripsService(db as never, {} as never, {} as never, {} as never, {} as never,
    { read: vi.fn().mockResolvedValue({ companyTimeZone: 'America/New_York' }) } as never, {} as never,
    notifications as never, undefined, undefined, clients as never);
  return { service, tx, row, db, notifications, clients, commissionRows };
}

describe('transfer validation and route authority', () => {
  it('requires request and decline notes; direct defaults to FOLLOW', () => {
    const toBrokerId = '11111111-1111-4111-8111-111111111111';
    expect(requestTransferSchema.safeParse({ toBrokerId }).success).toBe(false);
    expect(requestTransferSchema.safeParse({ toBrokerId, note: '  ' }).success).toBe(false);
    expect(declineTransferSchema.safeParse({}).success).toBe(false);
    expect(directTransferSchema.parse({ toBrokerId }).commission.mode).toBe('FOLLOW');
    expect(directTransferSchema.safeParse({ toBrokerId: null }).success).toBe(false);
  });
  it('refuses non-100 totals, duplicate brokers, and zero shares', () => {
    const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
    const split = (a: number, b: number) => [{ brokerId: ids[0], sharePercent: a }, { brokerId: ids[1], sharePercent: b }];
    expect(transferCommissionSchema.safeParse({ mode: 'SPLIT', split: split(60, 40) }).success).toBe(true);
    for (const shares of [split(60, 30), split(0, 100), split(60.001, 39.999), [{ brokerId: ids[0], sharePercent: 60 }, { brokerId: ids[0], sharePercent: 40 }]])
      expect(transferCommissionSchema.safeParse({ mode: 'SPLIT', split: shares }).success).toBe(false);
  });
  it('guards writes and leaves list/withdraw scoped by the service', () => {
    for (const name of ['directTransfer', 'approveTransfer', 'declineTransfer'] as const)
      expect(Reflect.getMetadata(ACCESS_KEY, TripsController.prototype[name])).toMatchObject({ module: Module.TRIPS, action: Action.ASSIGN });
    expect(Reflect.getMetadata(ACCESS_KEY, TripsController.prototype['requestTransfer'] as unknown as object)).toMatchObject({ action: Action.EDIT });
    expect(Reflect.getMetadata(ACCESS_KEY, TripsController.prototype['listTransfers'] as unknown as object)).toBeUndefined();
  });
  it('has one existing-trip broker writer; PATCH and approvals call it', () => {
    const code = readFileSync(new URL('./trips.service.ts', import.meta.url), 'utf8');
    expect(code.match(/data: \{ assignedBrokerId: input.toBrokerId/g)).toHaveLength(1);
    expect(code).toContain('await this.transfer(tx, user, id,');
    expect(code).toContain('await this.transfer(tx, user, request.tripId,');
    expect(code).not.toContain('brokerId: dto.assignedBrokerId, leadOrigin: current.leadOrigin');
  });
});

describe('direct transfer', () => {
  it.each([TripStatus.COMPLETED, TripStatus.CANCELLED])('refuses a %s trip', async status => {
    const { service, row } = fixture(); row.status = status;
    await expect(service.directTransfer(admin, 'trip', { toBrokerId: 'receiver', commission: { mode: 'FOLLOW' } })).rejects.toBeInstanceOf(BadRequestException);
  });
  it('refuses the same broker and archived/out-of-reach rows', async () => {
    const { service, tx } = fixture();
    await expect(service.directTransfer(admin, 'trip', { toBrokerId: 'original', commission: { mode: 'FOLLOW' } })).rejects.toThrow(/already with/);
    tx.trip.findFirst.mockResolvedValueOnce(null);
    await expect(service.directTransfer(admin, 'trip', { toBrokerId: 'receiver', commission: { mode: 'FOLLOW' } })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('cancels pending requests, tells both brokers and requester, and never moves the client implicitly', async () => {
    const { service, tx, notifications, clients } = fixture(); tx.tripTransfer.findMany.mockResolvedValueOnce([request] as never);
    await service.directTransfer(admin, 'trip', { toBrokerId: 'receiver', note: 'Desk handover', commission: { mode: 'FOLLOW' } });
    expect(tx.tripTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED' }) }));
    expect(tx.trip.update).toHaveBeenCalledWith(expect.objectContaining({ data: { assignedBrokerId: 'receiver', updatedById: admin.id } }));
    expect(notifications.notify).toHaveBeenCalledWith(['receiver'], expect.objectContaining({ kind: NotificationKind.TRIP_ASSIGNED }));
    expect(notifications.notify).toHaveBeenCalledWith(['original'], expect.objectContaining({ kind: NotificationKind.TRIP_TRANSFER_DECIDED }));
    expect(clients.assignBroker).not.toHaveBeenCalled();
    const audit = tx.auditLog.create.mock.calls.find(([args]) => args.data.action === 'trip.transferred')?.[0];
    expect(JSON.stringify(audit)).not.toContain('Desk handover');
  });
  it('suppresses assignment notice/task when the receiving broker is the actor', async () => {
    const { service, tx, notifications } = fixture();
    await service.directTransfer(admin, 'trip', { toBrokerId: admin.id, commission: { mode: 'KEEP' } });
    expect(tx.task.create).not.toHaveBeenCalled();
    expect(notifications.notify.mock.calls.every(([ids]) => !ids.includes(admin.id))).toBe(true);
  });
  it('explicit client reassignment requires CLIENTS ASSIGN and calls the owner in the same transaction', async () => {
    const { service, tx, clients } = fixture();
    const without = { ...admin, access: resolveAccess(UserRole.ADMIN, { TRIPS: ['VIEW', 'ASSIGN'] }) };
    await expect(service.directTransfer(without, 'trip', { toBrokerId: 'receiver', commission: { mode: 'KEEP' }, reassignClient: true })).rejects.toBeInstanceOf(ForbiddenException);
    const result = await service.directTransfer(admin, 'trip', { toBrokerId: 'receiver', commission: { mode: 'KEEP' }, reassignClient: true });
    expect(clients.assignBroker).toHaveBeenCalledWith(admin, 'client', 'receiver', tx);
    expect(result.transfer.clientReassigned).toBe(true);
  });
  it('records unassignment with KEEP', async () => {
    const { service, tx } = fixture();
    const result = await service.transfer(tx as never, admin, 'trip', { toBrokerId: null, commission: { mode: 'FOLLOW' } });
    expect(result.record).toMatchObject({ toBrokerId: null, commissionMode: 'KEEP', status: 'APPROVED' });
    expect(tx.commission.update).not.toHaveBeenCalled();
  });
  it('reuses booking commission creation for the first broker', async () => {
    const { service, tx, row } = fixture(); row.assignedBrokerId = null as never; tx.commission.findFirst.mockResolvedValueOnce(null as never);
    await service.directTransfer(admin, 'trip', { toBrokerId: 'receiver', commission: { mode: 'FOLLOW' } });
    expect(tx.commission.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ recipientUserId: 'receiver', rateId: 'new-rate' }) }));
  });
});

describe('transfer request decisions', () => {
  it('refuses ASSIGN holders and missing notes', async () => {
    const { service } = fixture();
    await expect(service.requestTransfer(admin, 'trip', { toBrokerId: 'receiver', note: 'Handover' })).rejects.toThrow('You can transfer this trip yourself');
    await expect(service.requestTransfer(broker, 'trip', { toBrokerId: 'receiver', note: '' })).rejects.toBeInstanceOf(BadRequestException);
  });
  it('notifies actual ASSIGN holders, excluding users whose stored set lacks it', async () => {
    const { service, notifications } = fixture();
    await service.requestTransfer(broker, 'trip', { toBrokerId: 'receiver', note: 'Handover' });
    expect(notifications.notify).toHaveBeenCalledWith(['approver'], expect.objectContaining({ kind: NotificationKind.TRIP_TRANSFER_REQUESTED }));
  });
  it('maps the partial unique race to 409', async () => {
    const { service, tx } = fixture(); tx.tripTransfer.create.mockRejectedValueOnce({ code: 'P2002' });
    await expect(service.requestTransfer(broker, 'trip', { toBrokerId: 'receiver', note: 'Handover' })).rejects.toThrow(/already waiting for approval/);
  });
  it('commits CANCELLED before reporting a stale approval as 409', async () => {
    const { service, row, tx, notifications } = fixture(); row.assignedBrokerId = 'other'; tx.tripTransfer.findMany.mockResolvedValueOnce([request] as never);
    await expect(service.decideTransfer(admin, 'request', 'approve', { commission: { mode: 'FOLLOW' } })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.tripTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED' }) }));
    expect(tx.trip.update).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(['original'], expect.objectContaining({ body: expect.stringContaining('moved since') }));
  });
  it('approves through transfer and tells the requester with the decision note', async () => {
    const { service, tx, notifications } = fixture();
    await service.decideTransfer(admin, 'request', 'approve', { commission: { mode: 'KEEP' }, decisionNote: 'Approved for cover' });
    expect(tx.tripTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'APPROVED' }) }));
    expect(notifications.notify).toHaveBeenCalledWith(['original'], expect.objectContaining({ title: 'Transfer approved', body: expect.stringContaining('Approved for cover') }));
  });
  it('declines only with a reason', async () => {
    const { service, tx } = fixture();
    await expect(service.decideTransfer(admin, 'request', 'decline', { commission: { mode: 'KEEP' } })).rejects.toBeInstanceOf(BadRequestException);
    await service.decideTransfer(admin, 'request', 'decline', { commission: { mode: 'KEEP' }, decisionNote: 'Keep this booking' });
    expect(tx.tripTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'DECLINED' }) }));
  });
  it('withdraw is requester-only, with 404 outside the request scope', async () => {
    const { service, tx } = fixture();
    await expect(service.decideTransfer(admin, 'request', 'withdraw', { commission: { mode: 'FOLLOW' } })).rejects.toBeInstanceOf(ForbiddenException);
    tx.tripTransfer.findFirst.mockResolvedValueOnce(null as never);
    await expect(service.decideTransfer(broker, 'request', 'withdraw', { commission: { mode: 'FOLLOW' } })).rejects.toBeInstanceOf(NotFoundException);
    await service.decideTransfer(broker, 'request', 'withdraw', { commission: { mode: 'FOLLOW' } });
    expect(tx.tripTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'WITHDRAWN' }) }));
  });
  it('lists all for approvers and own requests for brokers, with filters and full pagination', async () => {
    const { service, tx } = fixture();
    const result = await service.listTransfers(broker, { page: 2, limit: 10, status: 'PENDING', toBrokerId: 'receiver' });
    expect(tx.tripTransfer.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { status: 'PENDING', toBrokerId: 'receiver', createdById: broker.id }, skip: 10, take: 10 }));
    expect(result.meta).toMatchObject({ page: 2, limit: 10, total: 1, totalPages: 1 });
    await service.listTransfers(admin, { page: 1, limit: 10 });
    expect(tx.tripTransfer.count).toHaveBeenLastCalledWith({ where: {} });
  });
});

describe('automatic commission transfer', () => {
  it('copies receiver terms on the original booking date and records before/after', async () => {
    const { tx } = fixture();
    await transferCommissions(tx as never, trip, 'receiver', { mode: 'FOLLOW' }, admin.id, day, day, 'Handover');
    expect(tx.brokerCommissionRate.findMany).toHaveBeenCalledWith({ where: { brokerId: 'receiver', effectiveFrom: { lte: day } } });
    expect(tx.commission.update).toHaveBeenCalledWith({ where: { id: source.id }, data: expect.objectContaining({ recipientUserId: 'receiver', brokerId: 'receiver', percentage: 40, managementFeePercent: 5, rateId: 'new-rate' }) });
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: 'TRANSFER', before: expect.objectContaining({ recipientUserId: 'original', sharePercent: 100 }), after: expect.objectContaining({ recipientUserId: 'receiver', percentage: 40 }), reason: 'Handover' }) });
    expect(tx.commission.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ recipientType: 'BROKER', rateId: { not: null }, status: { notIn: ['PAID', 'CANCELLED'] }, deletedAt: null }) }));
  });
  it('keeps terms without a receiver rate and reports the warning', async () => {
    const { tx } = fixture(); tx.brokerCommissionRate.findMany.mockResolvedValueOnce([]);
    expect(await transferCommissions(tx as never, trip, 'receiver', { mode: 'FOLLOW' }, admin.id, day, day, 'Handover')).toHaveLength(1);
    expect(tx.commission.update.mock.calls[0][0].data).not.toHaveProperty('percentage');
  });
  it('keeps overridden terms when following', async () => {
    const { tx, commissionRows } = fixture(); commissionRows[0].overridden = true;
    await transferCommissions(tx as never, trip, 'receiver', { mode: 'FOLLOW' }, admin.id, day, day, 'Handover');
    expect(tx.brokerCommissionRate.findMany).not.toHaveBeenCalled();
    expect(tx.commission.update.mock.calls[0][0].data).not.toHaveProperty('percentage');
  });
  it('KEEP writes no commission and no eligible commission says so', async () => {
    const { tx } = fixture();
    await transferCommissions(tx as never, trip, 'receiver', { mode: 'KEEP' }, admin.id, day, day, 'Handover');
    expect(tx.commission.update).not.toHaveBeenCalled();
    tx.commission.findMany.mockResolvedValueOnce([]);
    expect(await transferCommissions(tx as never, trip, 'receiver', { mode: 'FOLLOW' }, admin.id, day, day, 'Handover')).toEqual(['No unpaid automatic broker commission to transfer.']);
  });
  it('SPLIT requires EDIT as well as ASSIGN and live brokers', async () => {
    const { service, tx } = fixture();
    const split = [{ brokerId: 'original', sharePercent: 60 }, { brokerId: 'receiver', sharePercent: 40 }];
    const without = { ...admin, access: resolveAccess(UserRole.ADMIN, { TRIPS: ['VIEW', 'ASSIGN'] }) };
    await expect(service.directTransfer(without, 'trip', { toBrokerId: 'receiver', commission: { mode: 'SPLIT', split } })).rejects.toThrow(/Commissions/);
    tx.user.findFirst.mockResolvedValueOnce(null as never);
    await expect(service.directTransfer(admin, 'trip', { toBrokerId: 'receiver', commission: { mode: 'SPLIT', split } })).rejects.toThrow(/broker does not exist/);
  });
  it('splits into recipient rows and writes SPLIT history per row', async () => {
    const { tx } = fixture();
    await transferCommissions(tx as never, trip, 'receiver', { mode: 'SPLIT', split: [{ brokerId: 'original', sharePercent: 60 }, { brokerId: 'receiver', sharePercent: 40 }] }, admin.id, day, day, 'Split cover');
    expect(tx.commission.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ brokerId: 'original', sharePercent: 60, overridden: false }) }));
    expect(tx.commission.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ brokerId: 'receiver', sharePercent: 40, overridden: false }) }));
    expect(tx.commissionChange.create).toHaveBeenCalledTimes(2);
    expect(tx.commissionChange.create.mock.calls.every(([args]) => args.data.kind === 'SPLIT')).toBe(true);
  });
  it('pins 60/40 amounts and rounds only after applying the share', () => {
    expect(estimateCommission({ ...source, sharePercent: 60 }, 10000)).toBe(1620);
    expect(estimateCommission({ ...source, sharePercent: 40 }, 10000)).toBe(1080);
    expect(estimateCommission({ ...source, percentage: 50, managementFeePercent: 0, sharePercent: 50 }, 0.05)).toBe(0.01);
  });
  it('keeps large valid split products exact through the final cent rounding', () => {
    expect(estimateCommission({ ...source, percentage: 82.51, managementFeePercent: 0, sharePercent: 75.11 }, 99867513.37)).toBe(61891154.71);
  });
  it('records money cleared by a split, including an overridden flat settlement', async () => {
    const { tx, commissionRows } = fixture();
    Object.assign(commissionRows[0], { basis: CommissionBasis.FLAT_FEE, percentage: null, managementFeePercent: null,
      amount: 1200, finalAmount: 900, overridden: true });
    await transferCommissions(tx as never, trip, 'receiver', { mode: 'SPLIT', split: [{ brokerId: 'original', sharePercent: 60 }, { brokerId: 'receiver', sharePercent: 40 }] }, admin.id, day, day, 'Split cover');
    expect(tx.commissionChange.create.mock.calls[0][0].data).toMatchObject({
      before: { basis: 'FLAT_FEE', amount: 1200, finalAmount: 900, overridden: true },
      after: { basis: 'PERCENT_OF_PROFIT', amount: null, finalAmount: null, overridden: false },
    });
  });
});
