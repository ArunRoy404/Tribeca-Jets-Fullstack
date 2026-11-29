import { describe, expect, it, vi } from 'vitest';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { ScheduleService } from './schedule.service.js';
import { dueDatesSchema } from './dto/schedule.dto.js';

/**
 * Feedback B6, R2-F5: due dates on the calendar. Each kind is read through its
 * owner only when the caller may see that module — a kind they may not see is
 * never queried, rather than queried and hidden.
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const window = { from: day('2026-12-01'), to: day('2026-12-31') };

function build() {
  const receivables = {
    dueDates: vi.fn().mockResolvedValue([{ id: 'b-inv', kind: 'CLIENT_PAYMENT_DUE', date: day('2026-12-05') }]),
  };
  const operatorPayments = {
    dueDates: vi.fn().mockResolvedValue([
      { id: 'a-bill', kind: 'PAY_OPERATOR', date: day('2026-12-05') },
      { id: 'c-bill', kind: 'PAY_OPERATOR', date: day('2026-12-02') },
    ]),
  };
  const service = new ScheduleService({} as never, receivables as never, operatorPayments as never);
  return { service, receivables, operatorPayments };
}

const userWith = (stored: Record<string, string[]>) => ({
  id: 'user', email: 'u@example.com', role: UserRole.ADMIN, access: resolveAccess(UserRole.ADMIN, stored),
});

describe('GET /schedule/due-dates', () => {
  it('reads both kinds for someone who may see both, in date order, paginated as one bounded page', async () => {
    const { service } = build();
    const admin = { id: 'admin', email: 'a@example.com', role: UserRole.ADMIN, access: resolveAccess(UserRole.ADMIN, null) };
    const result = await service.dueDates(admin, window);
    expect(result.items.map((row: { id: string }) => row.id)).toEqual(['c-bill', 'a-bill', 'b-inv']);
    expect(result.meta).toMatchObject({ total: 3, page: 1 });
  });

  it('never queries a kind the caller may not see', async () => {
    const { service, receivables, operatorPayments } = build();
    const invoicesOnly = userWith({ TRIPS: ['VIEW'], RECEIVABLES: ['VIEW'], SCHEDULE: ['VIEW'] });
    const result = await service.dueDates(invoicesOnly, window);
    expect(receivables.dueDates).toHaveBeenCalledWith(invoicesOnly, window.from, window.to);
    expect(operatorPayments.dueDates).not.toHaveBeenCalled();
    expect(result.items).toHaveLength(1);
  });

  it('reads nothing for someone who may see neither', async () => {
    const { service, receivables, operatorPayments } = build();
    const result = await service.dueDates(userWith({ TRIPS: ['VIEW'], SCHEDULE: ['VIEW'] }), window);
    expect(receivables.dueDates).not.toHaveBeenCalled();
    expect(operatorPayments.dueDates).not.toHaveBeenCalled();
    expect(result.items).toEqual([]);
  });

  it('refuses a window over 92 days, and one that ends before it starts', () => {
    expect(dueDatesSchema.safeParse({ from: '2026-12-01', to: '2027-03-02' }).success).toBe(true);
    expect(dueDatesSchema.safeParse({ from: '2026-12-01', to: '2027-03-03' }).success).toBe(false);
    expect(dueDatesSchema.safeParse({ from: '2026-12-02', to: '2026-12-01' }).success).toBe(false);
    expect(dueDatesSchema.safeParse({ from: '2026-12-01', to: '2026-12-31', status: 'SENT' }).success).toBe(false);
  });
});
