import { describe, expect, it, vi } from 'vitest';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { ReceivablesService } from './receivables.service.js';
import { createInvoiceSchema, queryInvoicesSchema } from './dto/receivable.dto.js';
import { standaloneTax } from './receivables.amounts.js';

const user = { id: 'broker', email: 'broker@example.com', role: UserRole.BROKER, access: resolveAccess(UserRole.BROKER, null) };
const clientId = '11111111-1111-4111-8111-111111111111';
const tripId = '22222222-2222-4222-8222-222222222222';
function setup() {
  const current = { id: 'invoice', reference: 1, createdAt: new Date(), tripId: null, clientId, description: 'Catering', amount: 1000, fetAmount: 75, fetRate: 0.075, status: 'DRAFT', issuedAt: null, payments: [] };
  const prisma = { invoice: { create: vi.fn().mockResolvedValue(current), update: vi.fn(), findFirst: vi.fn().mockResolvedValue(current), findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0) }, client: { findFirst: vi.fn().mockResolvedValue({ deletedAt: null }) } };
  const trips = { visibleWhere: vi.fn().mockReturnValue({ assignedBrokerId: 'broker' }), billingTarget: vi.fn().mockResolvedValue({ id: tripId, reference: 4, clientId, amountDue: 16125, totalPrice: 21125, creditApplied: 5000 }) };
  const settings = { read: vi.fn().mockResolvedValue({ defaultFetPercent: 7.5 }) };
  const clients = { visibleWhere: vi.fn().mockReturnValue({ assignedBrokerId: 'broker' }) };
  const service = new ReceivablesService(prisma as never, { record: vi.fn() } as never, trips as never, settings as never, clients as never, { forPayment: vi.fn() } as never);
  vi.spyOn(service, 'findOne').mockResolvedValue({} as never);
  return { service, prisma, trips, settings, current };
}
describe('B11 standalone invoices', () => {
  it.each([
    [{ amount: 5, description: 'Catering' }, 'clientId'],
    [{ amount: 5, clientId }, 'description'],
    [{ amount: 5, clientId, description: 'Catering', fetAmount: 0 }, 'fetAmount'],
    [{ amount: 5, tripId, chargeFet: false }, 'chargeFet'],
  ])('refuses invalid creation with a named field', async (body, field) => {
    const { service, prisma } = setup();
    const result = service.create(user, createInvoiceSchema.parse(body));
    await expect(result).rejects.toMatchObject({ response: expect.objectContaining({ [field]: expect.any(String) }) });
    expect(prisma.invoice.create).not.toHaveBeenCalled();
  });
  it('copies the settings rate, stores billed tax, and has no trip ceiling', async () => {
    const { service, prisma, trips } = setup();
    await service.create(user, createInvoiceSchema.parse({ clientId, description: 'Catering', amount: 1000, chargeFet: true }));
    expect(prisma.invoice.create.mock.calls[0][0].data).toMatchObject({ tripId: null, fetRate: 0.075, fetAmount: 75 });
    expect(trips.billingTarget).not.toHaveBeenCalled();
  });
  it('unticked FET is zero without reading settings', async () => {
    const { service, settings, prisma } = setup();
    await service.create(user, createInvoiceSchema.parse({ clientId, description: 'Ground transport', amount: 100 }));
    expect(prisma.invoice.create.mock.calls[0][0].data).toMatchObject({ fetRate: null, fetAmount: 0 });
    expect(settings.read).not.toHaveBeenCalled();
  });
  it('recomputes edited amounts at the saved rate after the setting changes; unticking clears both', async () => {
    const { service, settings, prisma } = setup();
    settings.read.mockResolvedValue({ defaultFetPercent: 10 });
    await service.update(user, 'invoice', { amount: 2000, chargeFet: true });
    expect(prisma.invoice.update.mock.calls[0][0].data).toMatchObject({ fetRate: 0.075, fetAmount: 150 });
    expect(settings.read).not.toHaveBeenCalled();
    await service.update(user, 'invoice', { chargeFet: false });
    expect(prisma.invoice.update.mock.calls[1][0].data).toMatchObject({ fetRate: null, fetAmount: 0 });
  });
  it('newly ticking copies the current setting', async () => {
    const { service, current, prisma } = setup();
    Object.assign(current, { fetRate: null, fetAmount: 0 });
    await service.update(user, 'invoice', { chargeFet: true });
    expect(prisma.invoice.update.mock.calls[0][0].data).toMatchObject({ fetRate: 0.075, fetAmount: 75 });
  });
  it('refuses kind changes both ways and caller-supplied tripless tax', async () => {
    const { service, current } = setup();
    await expect(service.update(user, 'invoice', { tripId })).rejects.toThrow();
    await expect(service.update(user, 'invoice', { fetAmount: 12 })).rejects.toThrow();
    Object.assign(current, { tripId });
    await expect(service.update(user, 'invoice', { tripId: null })).rejects.toThrow();
  });
  it('checks client reach on pick and names an unreachable client', async () => {
    const { service, prisma } = setup();
    prisma.client.findFirst.mockResolvedValue(null as never);
    await expect(service.create(user, createInvoiceSchema.parse({ clientId, description: 'Catering', amount: 1 }))).rejects.toThrow('client');
    expect(prisma.client.findFirst.mock.calls[0][0].where).toEqual({ id: clientId, assignedBrokerId: 'broker' });
  });
  it('keeps trip/client visibility OR and search OR as separate AND members', async () => {
    const { service, prisma } = setup();
    await service.findAll(user, queryInvoicesSchema.parse({ search: 'Catering', withoutTrip: 'true' }));
    const where = prisma.invoice.findMany.mock.calls[0][0].where;
    expect(where.AND[1]).toEqual({ OR: [{ tripId: { not: null }, trip: { assignedBrokerId: 'broker' } }, { tripId: null, client: { assignedBrokerId: 'broker' } }] });
    expect(where.AND[3]).toEqual({ tripId: null });
    expect(where.AND[5].OR).toBeDefined();
  });
  it('uses amount due rather than total price for the ceiling and names credit', async () => {
    const { service } = setup();
    await expect(service.create(user, createInvoiceSchema.parse({ tripId, amount: 16125.01 }))).rejects.toMatchObject({ response: { amount: expect.stringContaining('$5,000.00 of credit') } });
  });
  it('sums only live sent tripless charges by issue date, with scope', async () => {
    const { service, prisma } = setup();
    prisma.invoice.findMany.mockResolvedValue([{ amount: 0.1 }, { amount: 0.2 }] as never);
    const window = { from: new Date('2026-12-01'), to: new Date('2027-01-01') };
    expect(await service.otherInvoiced(user, window)).toBe(0.3);
    expect(prisma.invoice.findMany.mock.calls[0][0].where.AND[1]).toEqual({ tripId: null, deletedAt: null, status: 'SENT', issuedAt: { gte: window.from, lt: window.to } });
  });
  it('rounds billed tax half-up in cents', () => {
    expect(standaloneTax(1.4, 0.075)).toEqual({ fetRate: 0.075, fetAmount: 0.11 });
  });
});
