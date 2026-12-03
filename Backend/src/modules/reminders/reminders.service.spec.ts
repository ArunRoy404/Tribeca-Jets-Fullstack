import { describe, expect, it, vi } from 'vitest';
import { RemindersService } from './reminders.service.js';
const now = new Date('2026-12-03T20:00:00Z');
const due = new Date('2026-12-03T00:00:00Z');
function build(overrides = {}) {
  const settings = {
    read: vi
      .fn()
      .mockResolvedValue({
        companyTimeZone: 'America/New_York',
        followUpReminders: true,
        paymentReminders: true,
        quoteExpiryReminders: true,
        followUpReminderMinutes: 15,
        paymentReminderDays: 1,
        quoteExpiryWarningHours: 24,
        ...overrides,
      }),
  };
  const notifications = {
    notify: vi.fn().mockResolvedValue({ notified: 1, emailed: [] }),
    administrators: vi.fn().mockResolvedValue(['admin', 'broker']),
    operatorBillPayers: vi.fn().mockResolvedValue(['payer']),
  };
  const clients = {
    followUpsDue: vi
      .fn()
      .mockResolvedValue([
        {
          id: 'c',
          name: 'Client',
          assignedBrokerId: 'broker',
          nextFollowUpAt: now,
          followUpNote: 'Call back',
        },
      ]),
  };
  const invoices = {
    remindable: vi
      .fn()
      .mockResolvedValue([
        {
          id: 'i',
          number: 'INV-2026-0001',
          name: 'Client',
          assignedBrokerId: 'broker',
          dueDate: due,
        },
      ]),
  };
  const bills = {
    remindable: vi
      .fn()
      .mockResolvedValue([
        { id: 'b', number: 'OP-2026-0001', name: 'Operator', dueDate: due },
      ]),
  };
  const quotes = {
    expiringBetween: vi
      .fn()
      .mockResolvedValue([
        {
          id: 'q',
          reference: 1,
          name: 'Client',
          assignedBrokerId: 'broker',
          validUntil: due,
        },
      ]),
  };
  const service = new RemindersService(
    settings as never,
    notifications as never,
    clients as never,
    invoices as never,
    bills as never,
    quotes as never,
  );
  return { service, settings, notifications, clients, invoices, bills, quotes };
}

describe('system reminders', () => {
  it('reads settings once and sends every enabled kind to the people who can act', async () => {
    const { service, settings, notifications, invoices } = build();
    await service.run(now);
    expect(settings.read).toHaveBeenCalledTimes(1);
    expect(invoices.remindable).toHaveBeenCalledWith(due, 1);
    expect(notifications.notify).toHaveBeenCalledTimes(4);
    expect(notifications.notify).toHaveBeenCalledWith(
      ['broker'],
      expect.objectContaining({
        kind: 'FOLLOW_UP_DUE',
        body: 'Call back — 2026-12-03 at 15:00',
        dedupeKey: `follow-up:c:${now.toISOString()}`,
      }),
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      ['broker', 'admin'],
      expect.objectContaining({
        kind: 'INVOICE_DUE',
        title: 'INV-2026-0001 for Client is due today',
        link: '/dashboard/invoices/i',
      }),
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      ['payer'],
      expect.objectContaining({
        kind: 'OPERATOR_BILL_DUE',
        link: '/dashboard/operator-payments?bill=b',
      }),
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      ['broker'],
      expect.objectContaining({
        kind: 'QUOTE_EXPIRING',
        title: 'Quote Q-1 for Client expires 2026-12-03 at 23:59',
      }),
    );
    for (const [, notice] of notifications.notify.mock.calls)
      expect(notice).not.toHaveProperty('details');
  });
  it('every disabled kind avoids its owning read and sends nothing', async () => {
    const { service, notifications, clients, invoices, bills, quotes } = build({
      followUpReminders: false,
      paymentReminders: false,
      quoteExpiryReminders: false,
    });
    await service.run(now);
    for (const fn of [
      clients.followUpsDue,
      invoices.remindable,
      bills.remindable,
      quotes.expiringBetween,
      notifications.notify,
    ])
      expect(fn).not.toHaveBeenCalled();
  });
  it('no broker falls back to administrators for follow-ups and quotes', async () => {
    const { service, clients, quotes, notifications } = build();
    clients.followUpsDue.mockResolvedValue([
      { id: 'c', name: 'Client', nextFollowUpAt: now, assignedBrokerId: null },
    ]);
    quotes.expiringBetween.mockResolvedValue([
      {
        id: 'q',
        reference: 1,
        name: 'Client',
        validUntil: due,
        assignedBrokerId: null,
      },
    ]);
    await service.run(now);
    expect(notifications.notify).toHaveBeenCalledWith(
      ['admin', 'broker'],
      expect.objectContaining({ kind: 'FOLLOW_UP_DUE' }),
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      ['admin', 'broker'],
      expect.objectContaining({ kind: 'QUOTE_EXPIRING' }),
    );
  });
  it('does not catch up old follow-ups or expired quotes', async () => {
    const { service, clients, quotes, notifications } = build({
      paymentReminders: false,
    });
    clients.followUpsDue.mockResolvedValue([
      {
        id: 'c',
        name: 'Client',
        nextFollowUpAt: new Date(now.getTime() - 86_400_001),
      },
    ]);
    quotes.expiringBetween.mockResolvedValue([
      { id: 'q', name: 'Client', validUntil: new Date('2026-12-02T00:00:00Z') },
    ]);
    await service.run(now);
    expect(notifications.notify).not.toHaveBeenCalled();
  });
  it('failure of one kind does not stop the others; a failed run never throws', async () => {
    const { service, clients, notifications, settings } = build();
    clients.followUpsDue.mockRejectedValue(new Error('not logged'));
    await expect(service.run(now)).resolves.toBeUndefined();
    expect(notifications.notify).toHaveBeenCalledTimes(3);
    settings.read.mockRejectedValue(new Error('not logged'));
    await expect(service.run(now)).resolves.toBeUndefined();
  });
  it('overdue repeats only on day one and every seven days thereafter', async () => {
    const { service, invoices, bills, notifications } = build({
      followUpReminders: false,
      quoteExpiryReminders: false,
    });
    invoices.remindable.mockResolvedValue([
      {
        id: 'i',
        number: 'INV-1',
        name: 'Client',
        dueDate: new Date('2026-11-25T00:00:00Z'),
      },
    ]);
    bills.remindable.mockResolvedValue([
      {
        id: 'b',
        number: 'OP-1',
        name: 'Operator',
        dueDate: new Date('2026-12-01T00:00:00Z'),
      },
    ]);
    await service.run(now);
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith(
      ['admin', 'broker'],
      expect.objectContaining({
        kind: 'INVOICE_OVERDUE',
        dedupeKey: 'invoice:i:overdue:2026-11-25:1',
      }),
    );
  });
});
