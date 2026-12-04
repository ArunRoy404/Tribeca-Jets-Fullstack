import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import {
  CommissionBasis,
  CommissionChangeKind,
  CommissionRecipientType,
  CommissionStatus,
  LeadOrigin,
  LeadSource,
  UserRole,
} from '../../generated/prisma/enums.js';
import { Action, Module, allowedActions, resolveAccess } from '../../common/authorization/access.js';
import { ROLE_GRANTS } from '../../common/authorization/access.roles.js';
import { STAFF_ONLY_KEY } from '../../common/constants/auth.constants.js';
import { AccessGuard } from '../../common/guards/access.guard.js';
import { tallyTrips } from '../trips/trips.figures.js';
import { commissionsCents, estimateCommission, managementFee, netProfit, termsProblem } from './commissions.amounts.js';
import { changeLeadOrigin, raiseForBooking } from './commissions.booking.js';
import { LEAD_ORIGIN_BY_SOURCE, leadOriginFor, rateOn } from './commissions.rates.js';
import { CommissionsController } from './commissions.controller.js';
import { CommissionsService, historyWhere } from './commissions.service.js';
import { updateCommissionSchema } from './dto/commission.dto.js';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const at = (iso: string) => new Date(iso);
const admin = (stored: unknown = null) => ({
  id: 'admin', email: 'admin@example.com', role: UserRole.ADMIN, access: resolveAccess(UserRole.ADMIN, stored),
});

describe('Commissions · Set rates & overrides (B14a, A1)', () => {
  it('is Admin by default and locked for every other role', () => {
    expect(ROLE_GRANTS[UserRole.ADMIN][Module.COMMISSIONS]?.defaults).toContain(Action.EDIT);
    for (const role of [UserRole.BROKER, UserRole.ASSISTANT, UserRole.REFERRAL_AGENT, UserRole.ACCOUNTANT]) {
      expect(allowedActions(role, Module.COMMISSIONS), role).not.toContain(Action.EDIT);
    }
  });

  it('ships with a grant migration for every Admin who holds CREATE', () => {
    const migrations = join(dirname(fileURLToPath(import.meta.url)), '../../../prisma/migrations');
    const folder = readdirSync(migrations).find((name) => name.endsWith('_b14a_commission_rates'));
    const sql = readFileSync(join(migrations, folder!, 'migration.sql'), 'utf8');
    expect(sql).toMatch(/"permissions"->'COMMISSIONS'\) \? 'CREATE'/);
    // Idempotent, and a null set (role defaults) is left alone.
    expect(sql).toMatch(/NOT \(\("permissions"->'COMMISSIONS'\) \? 'EDIT'\)/);
    expect(sql).toMatch(/"permissions" IS NOT NULL/);
  });
});

describe('rateOn', () => {
  const rows = [
    { id: 'jan', effectiveFrom: day('2026-01-01'), createdAt: at('2025-12-20T10:00:00Z') },
    { id: 'mar-a', effectiveFrom: day('2026-03-01'), createdAt: at('2026-02-01T10:00:00Z') },
    { id: 'mar-b', effectiveFrom: day('2026-03-01'), createdAt: at('2026-02-02T10:00:00Z') },
  ];
  it('is null before the first rate', () => expect(rateOn(rows, day('2025-12-31'))).toBeNull());
  it('is the latest row on or before the day', () => {
    expect(rateOn(rows, day('2026-01-01'))?.id).toBe('jan');
    expect(rateOn(rows, day('2026-02-28'))?.id).toBe('jan');
  });
  it('a scheduled row is not in force until its day', () => expect(rateOn(rows, day('2026-02-28'))?.id).not.toMatch(/mar/));
  it('a later-created row for the same day replaces the first', () => expect(rateOn(rows, day('2026-03-01'))?.id).toBe('mar-b'));
});

describe('leadOriginFor', () => {
  it('maps every lead source', () => {
    for (const source of Object.values(LeadSource)) expect(LEAD_ORIGIN_BY_SOURCE[source], source).toBeDefined();
    expect(leadOriginFor(LeadSource.WEBSITE)).toBe(LeadOrigin.TRIBECA);
    expect(leadOriginFor(LeadSource.FACEBOOK_GROUP_1)).toBe(LeadOrigin.TRIBECA);
    expect(leadOriginFor(LeadSource.FACEBOOK_GROUP_2)).toBe(LeadOrigin.TRIBECA);
    expect(leadOriginFor(LeadSource.REFERRAL)).toBe(LeadOrigin.TRIBECA);
    expect(leadOriginFor(LeadSource.DIRECT)).toBe(LeadOrigin.BROKER);
    expect(leadOriginFor(LeadSource.TRAVEL_AGENT)).toBe(LeadOrigin.BROKER);
    expect(leadOriginFor(LeadSource.OTHER)).toBe(LeadOrigin.BROKER);
    expect(leadOriginFor(null)).toBeNull();
  });
});

describe('management fee and net profit', () => {
  const terms = { basis: CommissionBasis.PERCENT_OF_PROFIT, percentage: 30, amount: null, finalAmount: null, managementFeePercent: 10 };
  it('takes the fee off profit before the percentage: $10,000, 10%, 30% → $1,000 and $2,700', () => {
    expect(managementFee(terms, 10_000)).toBe(1_000);
    expect(estimateCommission(terms, 10_000)).toBe(2_700);
  });
  it('is unknown while profit is, and nothing on a loss', () => {
    expect(managementFee(terms, null)).toBeNull();
    expect(estimateCommission(terms, null)).toBeNull();
    expect(estimateCommission(terms, -500)).toBe(0);
    expect(managementFee(terms, -500)).toBe(0);
  });
  it('refuses a fee on a flat or custom commission', () => {
    expect(termsProblem({ basis: CommissionBasis.FLAT_FEE, percentage: null, amount: 500, managementFeePercent: 5 })).toMatch(/management fee/);
    expect(termsProblem({ basis: CommissionBasis.CUSTOM, percentage: null, amount: 500, managementFeePercent: 5 })).toMatch(/management fee/);
    expect(termsProblem({ basis: CommissionBasis.FLAT_FEE, percentage: null, amount: 500, managementFeePercent: null })).toBeNull();
  });
  it('sums commissions in cents; one unvalued row makes the sum unknown; cancelled counts nothing', () => {
    expect(commissionsCents([{ status: CommissionStatus.PENDING, value: 0.1 }, { status: CommissionStatus.PAID, value: 0.2 }])).toBe(30);
    expect(commissionsCents([{ status: CommissionStatus.PENDING, value: 100 }, { status: CommissionStatus.EARNED, value: null }])).toBeNull();
    expect(commissionsCents([{ status: CommissionStatus.CANCELLED, value: null }])).toBe(0);
    expect(netProfit(10_000, 270_000)).toBe(7_300);
    expect(netProfit(null, 0)).toBeNull();
    expect(netProfit(10_000, null)).toBeNull();
  });
  it('tallies commissions and net profit only over trips where both are known', () => {
    const figures: { profit: number | null }[] = [{ profit: 10_000 }, { profit: 5_000 }, { profit: null }];
    const tally = tallyTrips([{ ...figures[0], charterRevenue: 1, fetAmount: 0, expensesIncluded: 0, expensesExcluded: 0 },
      { ...figures[1], charterRevenue: 1, fetAmount: 0, expensesIncluded: 0, expensesExcluded: 0 },
      { ...figures[2], charterRevenue: 1, fetAmount: 0, expensesIncluded: 0, expensesExcluded: 0 }] as never, [270_000, null, 100]);
    expect(tally).toMatchObject({ commissions: 2_700, netProfit: 7_300, netProfitTripCount: 1 });
    expect(tallyTrips([] as never).commissions).toBeNull();
  });
});

/** A transaction double holding rate rows and commissions in memory. */
function fakeTx(options: { rates?: object[]; commissions?: Record<string, unknown>[] } = {}) {
  const commissions = options.commissions ?? [];
  const tx = {
    $queryRaw: vi.fn(async () => []),
    brokerCommissionRate: { findMany: vi.fn(async () => options.rates ?? []) },
    commission: {
      findFirst: vi.fn(async () => commissions.find((row) => !row.deletedAt) ?? null),
      findMany: vi.fn(async () => commissions.filter(row => !row.deletedAt)),
      create: vi.fn(async ({ data }) => { commissions.push({ ...data, id: 'new', reference: 9 }); return { id: 'new', reference: 9 }; }),
      update: vi.fn(async ({ data }) => Object.assign(commissions[0]!, data)),
    },
    trip: { update: vi.fn(async () => ({})) },
    commissionChange: { create: vi.fn(async () => ({})) },
    auditLog: { create: vi.fn(async () => ({})) },
  };
  return { tx, commissions };
}

describe('raiseForBooking', () => {
  const rate = { id: 'rate', effectiveFrom: day('2026-01-01'), createdAt: at('2025-12-01T00:00:00Z'), ownLeadPercent: 40, tribecaLeadPercent: 25, managementFeePercent: 10 };
  const trip = { id: 'trip', reference: 1048, brokerId: 'broker', leadOrigin: LeadOrigin.TRIBECA };

  it('raises one PENDING broker commission with the copied terms', async () => {
    const { tx } = fakeTx({ rates: [rate] });
    await expect(raiseForBooking(tx as never, trip, 'actor', day('2026-06-01'))).resolves.toBe('new');
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.commission.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        recipientType: CommissionRecipientType.BROKER, recipientUserId: 'broker', brokerId: 'broker',
        basis: CommissionBasis.PERCENT_OF_PROFIT, percentage: 25, managementFeePercent: 10,
        leadOrigin: LeadOrigin.TRIBECA, rateId: 'rate', overridden: false, status: CommissionStatus.PENDING,
      }),
    }));
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'commission.raised_for_booking' }) }));
  });

  it.each([
    ['no broker', { ...trip, brokerId: null }, [rate]],
    ['no lead origin', { ...trip, leadOrigin: null }, [rate]],
    ['no rate on the booking day', trip, [{ ...rate, effectiveFrom: day('2026-07-01') }]],
  ])('raises nothing with %s', async (_label, input, rates) => {
    const { tx } = fakeTx({ rates });
    await expect(raiseForBooking(tx as never, input as never, 'actor', day('2026-06-01'))).resolves.toBeNull();
    expect(tx.commission.create).not.toHaveBeenCalled();
  });

  it('never raises twice (a second path or a resubmitted create)', async () => {
    const { tx } = fakeTx({ rates: [rate], commissions: [{ id: 'existing', rateId: 'rate' }] });
    await expect(raiseForBooking(tx as never, trip, 'actor', day('2026-06-01'))).resolves.toBeNull();
    expect(tx.commission.create).not.toHaveBeenCalled();
  });
});

describe('changeLeadOrigin', () => {
  const base = { trip: { id: 'trip', reference: 1048, leadOrigin: LeadOrigin.BROKER, assignedBrokerId: 'broker' },
    leadOrigin: LeadOrigin.TRIBECA, reason: 'Came in through the website', actorId: 'admin', today: day('2026-06-01') };
  const commission = (overrides = {}) => ({ id: 'c1', reference: 7, status: CommissionStatus.PENDING, overridden: false,
    percentage: 40, brokerId: 'broker', rate: { ownLeadPercent: 40, tribecaLeadPercent: 25 }, ...overrides });

  it('re-copies a pending, not-overridden commission from the same rate row', async () => {
    const { tx, commissions } = fakeTx({ commissions: [commission()] });
    await expect(changeLeadOrigin(tx as never, base)).resolves.toMatchObject({ commissionUnchanged: false });
    expect(commissions[0]).toMatchObject({ percentage: 25, leadOrigin: LeadOrigin.TRIBECA });
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      kind: CommissionChangeKind.LEAD_ORIGIN, tripId: 'trip', commissionId: 'c1',
      before: { leadOrigin: LeadOrigin.BROKER, percentage: 40 }, after: { leadOrigin: LeadOrigin.TRIBECA, percentage: 25 },
    }) });
  });

  it.each([
    ['overridden', { overridden: true }],
    ['earned', { status: CommissionStatus.EARNED }],
  ])('leaves an %s commission alone and says so', async (_label, overrides) => {
    const { tx } = fakeTx({ commissions: [commission(overrides)] });
    const result = await changeLeadOrigin(tx as never, base);
    expect(result).toMatchObject({ commissionUnchanged: true, commissionUnchangedReason: expect.stringContaining('COM-7') });
    expect(tx.commission.update).not.toHaveBeenCalled();
    expect(tx.trip.update).toHaveBeenCalled();
    expect(tx.commissionChange.create).toHaveBeenCalled();
  });
  it('re-copies every pending split row from its own copied rate', async () => {
    const base = { trip: { id: 'trip', reference: 1, leadOrigin: LeadOrigin.BROKER, assignedBrokerId: 'broker' }, leadOrigin: LeadOrigin.TRIBECA, reason: 'Correct source', actorId: 'admin', today: day('2026-12-04') };
    const commissions = [
      { id: 'a', reference: 1, status: CommissionStatus.PENDING, overridden: false, brokerId: 'a', percentage: 30, rate: { ownLeadPercent: 30, tribecaLeadPercent: 20 } },
      { id: 'b', reference: 2, status: CommissionStatus.PENDING, overridden: false, brokerId: 'b', percentage: 40, rate: { ownLeadPercent: 40, tribecaLeadPercent: 25 } },
    ];
    const tx = { $queryRaw: vi.fn(), trip: { update: vi.fn() }, commission: { findMany: vi.fn().mockResolvedValue(commissions), update: vi.fn() }, commissionChange: { create: vi.fn() }, auditLog: { create: vi.fn() } };
    await changeLeadOrigin(tx as never, base);
    expect(tx.commission.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { percentage: 20, leadOrigin: LeadOrigin.TRIBECA, updatedById: 'admin' } });
    expect(tx.commission.update).toHaveBeenCalledWith({ where: { id: 'b' }, data: { percentage: 25, leadOrigin: LeadOrigin.TRIBECA, updatedById: 'admin' } });
    expect(tx.commissionChange.create).toHaveBeenCalledTimes(2);
  });

});

function service(prisma: Record<string, unknown>) {
  const settings = { read: vi.fn(async () => ({ companyTimeZone: 'UTC' })) };
  return new CommissionsService(prisma as never, { record: vi.fn() } as never, {} as never, settings as never);
}
const today = () => new Date().toISOString().slice(0, 10);

describe('rate changes', () => {
  const dto = { brokerId: 'broker', ownLeadPercent: 35, tribecaLeadPercent: 20, managementFeePercent: 5, reason: 'Annual review' };

  it('refuses a back-dated change', async () => {
    const svc = service({ user: { findFirst: vi.fn(async () => ({ id: 'broker' })) } });
    await expect(svc.createRate(admin(), { ...dto, effectiveFrom: day('2020-01-01') })).rejects.toMatchObject({
      status: 400, response: { errors: { effectiveFrom: expect.any(String) } },
    });
  });

  it('refuses someone who is not a broker', async () => {
    const svc = service({ user: { findFirst: vi.fn(async () => null) } });
    await expect(svc.createRate(admin(), { ...dto, effectiveFrom: day(today()) })).rejects.toMatchObject({ status: 400 });
  });

  it('writes the rate and its history row in one transaction', async () => {
    const row = { id: 'r2', brokerId: 'broker', effectiveFrom: day(today()), ownLeadPercent: 35, tribecaLeadPercent: 20,
      managementFeePercent: 5, reason: 'Annual review', createdAt: new Date(), createdBy: null };
    const tx = {
      $queryRaw: vi.fn(async () => []),
      brokerCommissionRate: {
        findMany: vi.fn(async () => [{ ...row, id: 'r1', effectiveFrom: day('2026-01-01'), createdAt: at('2025-12-01T00:00:00Z'), ownLeadPercent: 30 }]),
        create: vi.fn(async () => row),
      },
      commissionChange: { create: vi.fn(async () => ({})) },
      auditLog: { create: vi.fn(async () => ({})) },
    };
    const $transaction = vi.fn(async (run) => run(tx));
    const svc = service({ user: { findFirst: vi.fn(async () => ({ id: 'broker' })) }, $transaction });
    await svc.createRate(admin(), { ...dto, effectiveFrom: day(today()) });
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      kind: CommissionChangeKind.RATE, brokerId: 'broker', reason: 'Annual review',
      before: { ownLeadPercent: 30, tribecaLeadPercent: 20, managementFeePercent: 5 },
      after: { ownLeadPercent: 35, tribecaLeadPercent: 20, managementFeePercent: 5 },
    }) });
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain('Annual review');
  });

  it('a broker reads only their own current rates; anyone else is a 404', async () => {
    const broker = { id: 'broker', email: 'b@example.com', role: UserRole.BROKER, access: resolveAccess(UserRole.BROKER, null) };
    const findFirst = vi.fn(async () => ({ id: 'broker', effectiveFrom: day('2026-01-01'), brokerId: 'broker', ownLeadPercent: 30, tribecaLeadPercent: 20, managementFeePercent: 0, reason: 'secret', createdAt: new Date(), createdBy: null }));
    const svc = service({ user: { findFirst: vi.fn(async () => ({ id: 'broker' })) }, brokerCommissionRate: { findFirst } });
    const own = await svc.rates(broker, { brokerId: 'broker', page: 1, limit: 10 });
    expect(own).toEqual({ current: expect.not.objectContaining({ reason: expect.anything() }) });
    expect(Object.keys(own)).toEqual(['current']);
    await expect(svc.rates(broker, { brokerId: 'someone-else', page: 1, limit: 10 })).rejects.toMatchObject({ status: 404 });
  });
});

describe('per-booking override', () => {
  const tripId = '11111111-1111-4111-8111-111111111111';
  function setup(status: CommissionStatus = CommissionStatus.PENDING) {
    const row = { id: 'c1', reference: 7, tripId, recipientType: CommissionRecipientType.BROKER, recipientUserId: 'broker',
      recipientClientId: null, recipientName: null, recipientCompany: null, referralId: null, brokerId: 'broker',
      basis: CommissionBasis.PERCENT_OF_PROFIT, percentage: 30, amount: null, managementFeePercent: 10, rateId: 'rate', sharePercent: 60,
      status, finalAmount: null, paidAt: null, method: null, paymentReference: null };
    const tx = { $queryRaw: vi.fn(), commission: { findFirst: vi.fn(async () => row), findMany: vi.fn().mockResolvedValue([{ sharePercent: 40 }]), update: vi.fn(async () => row) }, commissionChange: { create: vi.fn(async () => ({})) } };
    const prisma = { commission: { findFirst: vi.fn(async () => row) }, $transaction: vi.fn(async (run) => run(tx)) };
    const svc = service(prisma);
    vi.spyOn(svc, 'findOne').mockResolvedValue({} as never);
    return { svc, tx, row };
  }

  it('needs Set rates & overrides', async () => {
    const { svc } = setup();
    const noEdit = admin({ COMMISSIONS: ['VIEW', 'CREATE', 'PAY', 'ARCHIVE'] });
    await expect(svc.update(noEdit, 'c1', { percentage: 35, reason: 'Big client' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('accepts a zero copied percentage without resetting other fields', () => {
    expect(updateCommissionSchema.parse({ percentage: 0 })).toEqual({ percentage: 0 });
    expect(updateCommissionSchema.safeParse({ percentage: 0.001 }).success).toBe(false);
  });

  it('final settlement needs EDIT as well as PAY, and a reason', async () => {
    const { svc } = setup();
    await expect(svc.update(admin({ COMMISSIONS: ['VIEW', 'PAY'] }), 'c1', { finalAmount: 500 })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.update(admin(), 'c1', { finalAmount: 500 })).rejects.toMatchObject({ status: 400, response: { errors: { reason: expect.any(String) } } });
  });

  it('records the final amount override in the same transaction', async () => {
    const { svc, tx } = setup();
    await svc.update(admin(), 'c1', { finalAmount: 500, reason: 'Agreed settlement' });
    expect(tx.commission.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ finalAmount: 500, overridden: true }) }));
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      before: expect.objectContaining({ finalAmount: null }), after: expect.objectContaining({ finalAmount: 500 }),
    }) });
  });

  it('a hand-raised broker basis/amount change cannot bypass overrides', async () => {
    const { svc, row } = setup(); row.rateId = null as never;
    const dto = { basis: CommissionBasis.FLAT_FEE, amount: 500 };
    await expect(svc.update(admin({ COMMISSIONS: ['VIEW', 'CREATE'] }), 'c1', dto)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.update(admin(), 'c1', dto)).rejects.toMatchObject({ status: 400, response: { errors: { reason: expect.any(String) } } });
  });

  it('re-reads status after taking the locks and refuses a payment that won the race', async () => {
    const { svc, tx, row } = setup();
    tx.commission.findFirst.mockResolvedValue({ ...row, status: CommissionStatus.PAID });
    await expect(svc.update(admin(), 'c1', { percentage: 35, reason: 'Concurrent change' })).rejects.toMatchObject({ status: 400 });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.commission.update).not.toHaveBeenCalled();
  });

  it('history captures the locked terms, not the earlier snapshot', async () => {
    const { svc, tx, row } = setup();
    tx.commission.findFirst.mockResolvedValue({ ...row, percentage: 25 });
    await svc.update(admin(), 'c1', { percentage: 35, reason: 'Concurrent change' });
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      before: expect.objectContaining({ percentage: 25 }), after: expect.objectContaining({ percentage: 35 }),
    }) });
  });

  it('needs a reason, named', async () => {
    const { svc } = setup();
    await expect(svc.update(admin(), 'c1', { percentage: 35 })).rejects.toMatchObject({ status: 400, response: { errors: { reason: expect.any(String) } } });
  });

  it('refuses a paid commission', async () => {
    const { svc } = setup(CommissionStatus.PAID);
    await expect(svc.update(admin(), 'c1', { percentage: 35, reason: 'Big client' })).rejects.toMatchObject({ status: 400 });
  });

  it('refuses split share edits above 100 in total, in the trip lock', async () => {
    const { svc, tx } = setup();
    await expect(svc.update(admin(), 'c1', { sharePercent: 70, reason: 'More cover' })).rejects.toThrow(/cannot exceed 100/);
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.commission.update).not.toHaveBeenCalled();
  });
  it('share edits need EDIT and a reason; valid changes record an override', async () => {
    const { svc, tx } = setup();
    await expect(svc.update(admin({ COMMISSIONS: ['VIEW', 'CREATE'] }), 'c1', { sharePercent: 50, reason: 'Cover' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.update(admin(), 'c1', { sharePercent: 50 })).rejects.toMatchObject({ status: 400 });
    await svc.update(admin(), 'c1', { sharePercent: 50, reason: 'Cover' });
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({ before: expect.objectContaining({ sharePercent: 60 }), after: expect.objectContaining({ sharePercent: 50 }) }) });
  });

  it('sets overridden and writes the history row with it', async () => {
    const { svc, tx } = setup(CommissionStatus.EARNED);
    await svc.update(admin(), 'c1', { percentage: 35, reason: 'Big client' });
    expect(tx.commission.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ percentage: 35, overridden: true }) }));
    expect(tx.commissionChange.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      kind: CommissionChangeKind.OVERRIDE, tripId, commissionId: 'c1', brokerId: 'broker', reason: 'Big client',
      before: expect.objectContaining({ percentage: 30, managementFeePercent: 10 }),
      after: expect.objectContaining({ percentage: 35, managementFeePercent: 10 }),
    }) });
  });
});

describe('the history is permanent (A2)', () => {
  it('nothing in the module updates or deletes a rate or a history row', () => {
    const folder = dirname(fileURLToPath(import.meta.url));
    const sources = [folder, join(folder, '../trips')].flatMap((dir) =>
      readdirSync(dir).filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map((name) => readFileSync(join(dir, name), 'utf8')));
    for (const source of sources) {
      expect(source).not.toMatch(/brokerCommissionRate\.(update|updateMany|delete|deleteMany|upsert)\b/);
      expect(source).not.toMatch(/commissionChange\.(update|updateMany|delete|deleteMany|upsert)\b/);
    }
  });

  it('keeps the filters and the search in one AND', () => {
    const where = historyWhere({ page: 1, limit: 10, brokerId: 'b', kind: CommissionChangeKind.RATE, search: 'TJ-1048' });
    expect(Object.keys(where)).toEqual(['AND']);
    expect(where.AND).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: CommissionChangeKind.RATE }),
      { OR: [{ brokerId: 'b' }, { before: { path: ['brokerId'], equals: 'b' } }] },
      { OR: expect.arrayContaining([{ trip: { reference: 1048 } }]) },
    ]));
  });

  it('rates and history are refused to a referral agent; history needs Set rates & overrides', () => {
    for (const name of ['rates', 'createRate', 'history'] as const) {
      expect(Reflect.getMetadata(STAFF_ONLY_KEY, CommissionsController.prototype[name]), name).toBe(true);
    }
    const guard = new AccessGuard(new Reflector());
    const context = (name: keyof CommissionsController, role: UserRole) => ({
      getHandler: () => CommissionsController.prototype[name], getClass: () => CommissionsController,
      switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u', email: 'u@example.com', role, access: resolveAccess(role, null) } }) }),
    }) as never;
    expect(() => guard.canActivate(context('rates', UserRole.REFERRAL_AGENT))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context('history', UserRole.BROKER))).toThrow(ForbiddenException);
    expect(guard.canActivate(context('history', UserRole.ADMIN))).toBe(true);
  });
});
