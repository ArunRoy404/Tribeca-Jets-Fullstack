import { tripFigures } from '../trips/trips.figures.js';
import { describe, expect, it, vi } from 'vitest';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { ClientCreditsService } from './client-credits.service.js';
const user = { id: 'owner', email: 'owner@example.com', role: UserRole.SUPER_ADMIN, access: resolveAccess(UserRole.SUPER_ADMIN, null) };
function setup() {
  const target = { id: 'credit', clientId: 'client', type: 'APPLICATION', amount: 5000, beforeFet: true, appliedToTripId: 'trip', deletedAt: null };
  const prisma = { clientCredit: {
    groupBy: vi.fn().mockResolvedValue([{ type: 'CREDIT', _sum: { amount: 100000 } }]),
    findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue(target),
    create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...target, ...data })),
    update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...target, ...data })),
  } };
  const audit = { record: vi.fn() };
  const trip = { id: 'trip', reference: 1048, basePrice: 20000, fetEnabled: true, fetRate: 0.075, operatorCost: 16000, lineItems: [] };
  const trips = { pricedRows: vi.fn(async (rows: any[], _tx: unknown, credits: Map<string, any>) => rows.map(row => ({...row, figures:tripFigures(row,credits.get(row.id))}))), assertCreditTarget: vi.fn(), creditPricingTarget: vi.fn().mockResolvedValue(trip) };
  const service = new ClientCreditsService(prisma as never, audit as never, { subjectRef: vi.fn().mockResolvedValue({ label: 'Client', archived: false }) } as never, trips as never);
  const body = { clientId: 'client', type: 'APPLICATION' as const, amount: 5000, occurredAt: new Date(), appliedToTripId: 'trip', beforeFet: true };
  return { service, prisma, audit, target, trip, body, trips };
}
describe('B11 trip credit guards and timeline', () => {
  it.each(['create', 'update', 'restore'] as const)('refuses before-FET credit above the charter on %s', async (operation) => {
    const { service, prisma, target, body } = setup();
    prisma.clientCredit.findMany.mockResolvedValue([{ appliedToTripId: 'trip', beforeFet: true, amount: 16000 }] as never);
    const result = operation === 'create' ? service.create(user, body) : operation === 'update' ? service.update(user, target.id, { amount: 5000 }) : (target.deletedAt = new Date() as never, service.restore(user, target.id));
    await expect(result).rejects.toThrow("Credit before FET can't exceed the charter price of TJ-1048");
    expect(prisma.clientCredit.create).not.toHaveBeenCalled();
    expect(prisma.clientCredit.update).not.toHaveBeenCalled();
  });
  it.each(['create', 'update', 'restore'] as const)('refuses total credits exceeding the tax-adjusted price on %s', async (operation) => {
    const { service, target, body } = setup();
    body.beforeFet = false; body.amount = 21500.01;
    Object.assign(target, { beforeFet: false, amount: body.amount });
    const result = operation === 'create' ? service.create(user, body) : operation === 'update' ? service.update(user, target.id, { amount: body.amount }) : (target.deletedAt = new Date() as never, service.restore(user, target.id));
    await expect(result).rejects.toThrow("Credit applied can't exceed the total price");
  });
  it('excludes the edited row before summing and writes no reason into the Trip audit', async () => {
    const { service, audit, prisma } = setup();
    await service.update(user, 'credit', { amount: 6000, reason: 'Private desk reason' });
    expect(prisma.clientCredit.findMany.mock.calls[0][0].where.id).toEqual({ not: 'credit' });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'trip.credit_changed', entityType: 'Trip', entityId: 'trip', metadata: { amount: 6000, beforeFet: true, creditId: 'credit' } }));
  });
  it.each(['create', 'remove', 'restore'] as const)('audits the trip on %s without recording any payment', async (operation) => {
    const { service, body, target, audit, prisma } = setup();
    if (operation === 'create') await service.create(user, body);
    else if (operation === 'remove') await service.remove(user, target.id);
    else { target.deletedAt = new Date() as never; await service.restore(user, target.id); }
    const action = { create: 'applied', remove: 'withdrawn', restore: 'restored' }[operation];
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: `trip.credit_${action}`, entityType: 'Trip', metadata: { amount: 5000, beforeFet: true, creditId: 'credit' } }));
    expect(prisma).not.toHaveProperty('invoicePayment');
  });
  it('stores beforeFet as true when there is no linked trip', async () => {
    const { service, prisma, body } = setup();
    await service.create(user, { ...body, appliedToTripId: undefined, beforeFet: false });
    expect(prisma.clientCredit.create.mock.calls[0][0].data.beforeFet).toBe(true);
  });
  it('sums only live applications in cents, split before and after FET', async () => {
    const { service, prisma } = setup();
    prisma.clientCredit.findMany.mockResolvedValue([{ appliedToTripId: 'trip', beforeFet: true, amount: 0.1 }, { appliedToTripId: 'trip', beforeFet: false, amount: 0.2 }] as never);
    expect(await service.appliedToTrips(['trip'])).toEqual(new Map([['trip', { beforeFet: 10, afterFet: 20 }]]));
    expect(prisma.clientCredit.findMany.mock.calls[0][0].where).toEqual({ appliedToTripId: { in: ['trip'] }, type: 'APPLICATION', deletedAt: null });
  });
});
