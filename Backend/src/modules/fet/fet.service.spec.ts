import { describe, expect, it, vi } from 'vitest';
import { FetService } from './fet.service.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { queryFetSchema } from './fet.dto.js';
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const user = {
  id: 'admin',
  email: 'admin@example.com',
  role: UserRole.ADMIN,
  access: resolveAccess(UserRole.ADMIN, null),
};
const invoice = {
  id: 'invoice',
  clientId: 'client',
  tripId: null,
  amount: 10000,
  fetAmount: 750,
  fetRate: 0.075,
};
function setup() {
  const payment = {
    id: 'payment',
    invoiceId: invoice.id,
    amount: 5375,
    paidAt: day('2026-11-01'),
    deletedAt: null,
    createdAt: day('2026-11-02'),
    updatedById: 'admin',
  };
  let entry: Record<string, any> | null = null;
  const audit: any[] = [];
  const tx: any = {
    $queryRaw: vi.fn(),
    invoice: { update: vi.fn() },
    invoicePayment: { findMany: vi.fn(async () => [payment]) },
    fetEntry: {
      findUnique: vi.fn(async () => entry),
      findFirst: vi.fn(async () => entry),
      findMany: vi.fn(async () => (entry ? [entry] : [])),
      count: vi.fn(async () => (entry ? 1 : 0)),
      create: vi.fn(async ({ data }) => {
        entry = {
          id: 'entry',
          adjustments: [],
          exempt: false,
          reportedAt: null,
          irsPaymentId: null,
          deletedAt: null,
          ...data,
        };
        return entry;
      }),
      update: vi.fn(async ({ data }) => Object.assign(entry!, data)),
      updateMany: vi.fn(async ({ data }) => {
        Object.assign(entry!, data);
        return { count: 1 };
      }),
    },
    fetAdjustment: {
      create: vi.fn(async ({ data }) => {
        const a = {
          id: `a${entry!.adjustments.length}`,
          deletedAt: null,
          ...data,
        };
        entry!.adjustments.push(a);
        return a;
      }),
    },
    auditLog: {
      create: vi.fn(async ({ data }) => {
        audit.push(data);
        return data;
      }),
      findMany: vi.fn(async () => audit.map((a) => ({ entityId: a.entityId }))),
    },
    $transaction: vi.fn(async (work) => work(tx)),
  };
  const settings = {
    read: vi.fn().mockResolvedValue({
      fetDueDays: 14,
      fetWarningDays: 3,
      companyTimeZone: 'America/New_York',
    }),
  };
  const service = new FetService(tx, settings as never);
  return { service, tx, payment, settings, entry: () => entry };
}
describe('payment-owned FET snapshots', () => {
  it('creates a tripless entry with the invoice rate and setting deadline', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()).toMatchObject({
      fetAmount: 375,
      taxableAmount: 5000,
      dueDate: day('2026-11-15'),
      fetRate: 0.075,
      tripId: null,
    });
  });
  it('no entry for zero FET, and synchronization is not a credit write', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, {
      ...invoice,
      fetAmount: 0,
    });
    expect(b.tx.fetEntry.create).not.toHaveBeenCalled();
  });
  it('follows an unreported edit, withdrawal and restoration without losing the snapshot id', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    Object.assign(b.payment, { amount: 1075, paidAt: day('2026-11-03') });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()).toMatchObject({
      id: 'entry',
      fetAmount: 75,
      dueDate: day('2026-11-17'),
    });
    Object.assign(b.payment, { deletedAt: new Date() });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()?.deletedAt).toBeInstanceOf(Date);
    Object.assign(b.payment, { deletedAt: null });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()).toMatchObject({
      id: 'entry',
      fetAmount: 75,
      deletedAt: null,
    });
  });
  it('freezes after reporting, appends deltas once on edit/date/withdraw, then offsets on restore', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    Object.assign(b.entry()!, { reportedAt: day('2026-11-02') });
    Object.assign(b.payment, { amount: 1075, paidAt: day('2026-11-03') });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()).toMatchObject({
      fetAmount: 375,
      paidAt: day('2026-11-01'),
    });
    expect(b.entry()?.adjustments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'AMOUNT', fetDelta: -300 }),
        expect.objectContaining({
          kind: 'PAYMENT_DATE',
          effectiveDate: day('2026-11-03'),
        }),
      ]),
    );
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()?.adjustments).toHaveLength(2);
    Object.assign(b.payment, { deletedAt: new Date() });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()?.adjustments.at(-1)).toMatchObject({
      kind: 'REFUND',
      fetDelta: -75,
    });
    Object.assign(b.payment, { deletedAt: null });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()?.adjustments.at(-1)).toMatchObject({
      kind: 'AMOUNT',
      fetDelta: 75,
    });
    expect(b.entry()?.deletedAt).toBeNull();
  });
  it('does not reset existing deadlines when Settings changes', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    b.settings.read.mockResolvedValue({
      fetDueDays: 30,
      fetWarningDays: 3,
      companyTimeZone: 'America/New_York',
    });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.entry()?.dueDate).toEqual(day('2026-11-15'));
  });
  it('preserves a manual correction when a payment is synchronized again', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    Object.assign(b.entry()!, { reportedAt: day('2026-11-02') });
    b.entry()!.adjustments.push({
      id: 'manual',
      kind: 'AMOUNT',
      fetDelta: -25,
      taxableDelta: 0,
      reason: 'Accountant correction',
      deletedAt: null,
    });
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    expect(b.tx.fetAdjustment.create).not.toHaveBeenCalled();
    expect(b.entry()?.adjustments).toHaveLength(1);
  });
  it('omits client and broker relations at the select boundary for an Accountant', async () => {
    const b = setup();
    const accountant = {
      ...user,
      role: UserRole.ACCOUNTANT,
      access: resolveAccess(UserRole.ACCOUNTANT, null),
    };
    await b.service.findAll(accountant, queryFetSchema.parse({}));
    const select = b.tx.fetEntry.findMany.mock.calls[0][0].select;
    expect(select).not.toHaveProperty('client');
    expect(select).not.toHaveProperty('clientId');
    expect(select.trip.select).not.toHaveProperty('assignedBroker');
    await expect(
      b.service.findAll(
        accountant,
        queryFetSchema.parse({
          clientId: '11111111-1111-4111-8111-111111111111',
        }),
      ),
    ).rejects.toThrow('Clients · View');
  });
  it('links an independent IRS amount, archives/unlinks and restores the same entry ids', async () => {
    const b = setup();
    await b.service.forPayment(b.tx, b.payment as never, invoice);
    const irs = {
      id: 'irs',
      amount: 400,
      paidAt: day('2026-11-15'),
      deletedAt: null,
      entries: [b.entry()],
    };
    b.tx.fetIrsPayment = {
      create: vi.fn(async () => irs),
      findUnique: vi.fn(async () => ({
        ...irs,
        entries: b.entry()?.irsPaymentId ? [b.entry()] : [],
      })),
      update: vi.fn(async ({ data }) => Object.assign(irs, data)),
    };
    const paid = await b.service.pay(user, {
      entryIds: ['entry'],
      amount: 400,
      paidAt: day('2026-11-15'),
    });
    expect(paid).toMatchObject({ amount: 400, entryFet: 375, difference: 25 });
    expect(b.entry()?.irsPaymentId).toBe('irs');
    await b.service.archiveIrs(user, 'irs');
    expect(b.entry()?.irsPaymentId).toBeNull();
    await b.service.archiveIrs(user, 'irs', true);
    expect(b.entry()?.irsPaymentId).toBe('irs');
    expect(b.entry()?.fetAmount).toBe(375);
  });
});
