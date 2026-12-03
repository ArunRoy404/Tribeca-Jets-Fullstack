import { describe, expect, it, vi } from 'vitest';
import { ClientsService } from '../clients/clients.service.js';
import { QuotesService } from '../quotes/quotes.service.js';
import { ReceivablesService } from '../receivables/receivables.service.js';
import { OperatorPaymentsService } from '../operator-payments/operator-payments.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { UserRole } from '../../generated/prisma/enums.js';

const today = new Date('2026-12-03T00:00:00Z');

describe('owning services provide system reminder facts', () => {
  it('live follow-ups use the inclusive timestamp bounds', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await ClientsService.prototype.followUpsDue.call(
      { prisma: { client: { findMany } } } as never,
      today,
      today,
    );
    expect(findMany.mock.calls[0][0].where).toEqual({
      deletedAt: null,
      nextFollowUpAt: { gte: today, lte: today },
    });
  });
  it('quotes exclude draft, approved, rejected, expired and archived records in the query', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await QuotesService.prototype.expiringBetween.call(
      { prisma: { quote: { findMany } } } as never,
      today,
      today,
    );
    expect(findMany.mock.calls[0][0].where).toEqual({
      deletedAt: null,
      status: { in: ['SENT', 'VIEWED'] },
      validUntil: { gte: today, lte: today },
    });
  });
  it('invoices exclude draft, cancelled and archived records and trips, then compute paid state', async () => {
    const row = {
      id: 'i',
      reference: 1,
      createdAt: today,
      dueDate: today,
      status: 'SENT',
      amount: 100,
      fetAmount: 0,
      payments: [],
      client: { firstName: 'Alex', lastName: 'Morgan' },
      trip: { assignedBrokerId: 'broker' },
    };
    const findMany = vi
      .fn()
      .mockResolvedValue([
        row,
        { ...row, id: 'paid', payments: [{ amount: 100 }] },
        { ...row, id: 'zero', amount: 0 },
      ]);
    const rows = await ReceivablesService.prototype.remindable.call(
      { prisma: { invoice: { findMany } } } as never,
      today,
      1,
    );
    expect(rows.map((r) => r.id)).toEqual(['i']);
    expect(rows[0].state).toBe('DUE');
    expect(rows[0]).not.toHaveProperty('amount');
    expect(findMany.mock.calls[0][0]).toMatchObject({
      where: { deletedAt: null, status: 'SENT', OR: [{ trip: { deletedAt: null } }, { tripId: null }] },
      select: { payments: { where: { deletedAt: null } } },
    });
  });
  it('operator bills exclude cancelled and archived records and trips, then compute paid state', async () => {
    const row = {
      id: 'b',
      reference: 1,
      createdAt: today,
      dueDate: today,
      status: 'OPEN',
      amount: 100,
      payments: [],
      operator: { name: 'Operator' },
      trip: { assignedBrokerId: null },
    };
    const findMany = vi
      .fn()
      .mockResolvedValue([
        row,
        { ...row, id: 'paid', payments: [{ amount: 100 }] },
      ]);
    const rows = await OperatorPaymentsService.prototype.remindable.call(
      { prisma: { operatorPayable: { findMany } } } as never,
      today,
      0,
    );
    expect(rows.map((r) => r.id)).toEqual(['b']);
    expect(rows[0].state).toBe('DUE');
    expect(findMany.mock.calls[0][0]).toMatchObject({
      where: {
        deletedAt: null,
        status: 'OPEN',
        trip: { deletedAt: null },
        dueDate: { lte: today },
      },
      select: { payments: { where: { deletedAt: null } } },
    });
  });
  it('bill payers follow personal PAY sets including withheld defaults and granted extras', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { id: 'owner', role: UserRole.SUPER_ADMIN, permissions: null },
      {
        id: 'admin-withheld',
        role: UserRole.ADMIN,
        permissions: { OPERATOR_PAYMENTS: ['VIEW'] },
      },
      {
        id: 'broker',
        role: UserRole.BROKER,
        permissions: { OPERATOR_PAYMENTS: ['VIEW', 'PAY'] },
      },
      { id: 'default-admin', role: UserRole.ADMIN, permissions: null },
    ]);
    const ids = await NotificationsService.prototype.operatorBillPayers.call({
      prisma: { user: { findMany } },
    } as never);
    expect(ids).toContain('owner');
    expect(ids).toContain('default-admin');
    expect(ids).not.toContain('admin-withheld');
    expect(ids).toContain('broker');
    expect(findMany.mock.calls[0][0].where).toEqual({
      status: 'ACTIVE',
      deletedAt: null,
      role: { not: 'REFERRAL_AGENT' },
    });
  });
});
