import { describe, expect, it } from 'vitest';
import { allocateFet, fetDigests, fetStage, tally } from './fet.amounts.js';
import { priceQuote } from '../quotes/quotes.pricing.js';
import { toCents } from '../../common/money/cents.js';
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const row = (extra = {}) => ({
  paidAt: day('2026-11-01'),
  dueDate: day('2026-11-15'),
  fetAmount: 375,
  exempt: false,
  reportedAt: null,
  irsPaymentId: null,
  adjustments: [],
  ...extra,
});
describe('FET allocation in cents', () => {
  it('carves $375 from each $5,375 on Ari’s invoice', () => {
    expect(allocateFet(5375, 10000, 750)).toEqual({
      paymentAmount: 5375,
      taxableAmount: 5000,
      fetAmount: 375,
    });
    expect(allocateFet(5375, 10000, 750, 537500, 37500).fetAmount).toBe(375);
  });
  it('assigns the exact final remainder on three uneven payments', () => {
    let paid = 0,
      fet = 0;
    for (const payment of [3.33, 3.33, 4.09]) {
      const a = allocateFet(payment, 10, 0.75, paid, fet);
      paid += toCents(payment);
      fet += toCents(a.fetAmount);
    }
    expect(fet).toBe(75);
  });
  it('handles included and tripless invoice snapshots identically and no FET as zero', () => {
    expect(allocateFet(10750, 10000, 750).fetAmount).toBe(750);
    expect(allocateFet(100, 100, 0).fetAmount).toBe(0);
  });
});
describe('included pricing', () => {
  const input = {
    basePrice: 10750,
    fetEnabled: true,
    fetIncluded: true,
    fetRate: 0.075,
    operatorCost: 8000,
    lineItems: [],
  };
  it('extracts $750 without treating tax as revenue or profit', () => {
    expect(priceQuote(input)).toMatchObject({
      fetAmount: 750,
      totalPrice: 10750,
      charterRevenue: 10000,
      grossProfit: 2000,
    });
  });
  it('credits reduce taxable base before extraction', () => {
    expect(priceQuote(input, { beforeFet: 107500, afterFet: 0 })).toMatchObject(
      { taxableBase: 9675, fetAmount: 675, amountDue: 9675 },
    );
  });
  it('keeps added mode unchanged', () => {
    expect(priceQuote({ ...input, fetIncluded: false })).toMatchObject({
      fetAmount: 806.25,
      totalPrice: 11556.25,
      charterRevenue: 10750,
    });
  });
});
describe('stages, calendar payment buckets and reminders', () => {
  it('payment-date corrections move effective dates and deadlines without rewriting the snapshot', () => {
    const corrected = row({
      adjustments: [
        { kind: 'PAYMENT_DATE', effectiveDate: day('2027-01-01'), fetDelta: 0 },
      ],
    });
    expect(tally([corrected], day('2027-01-12'), 3, 'quarter')[0].period).toBe(
      '2027-Q1',
    );
    expect(fetStage(corrected, day('2027-01-12'), 3)).toBe('DUE_SOON');
    expect(fetDigests([corrected], day('2027-01-15'), 3)[0].stage).toBe('DUE');
    expect(corrected.paidAt).toEqual(day('2026-11-01'));
  });
  it.each([
    ['2026-11-01', 'UPCOMING'],
    ['2026-11-12', 'DUE_SOON'],
    ['2026-11-15', 'READY'],
    ['2026-11-16', 'READY'],
  ])('%s computes %s', (today, stage) =>
    expect(fetStage(row(), day(today), 3)).toBe(stage),
  );
  it('separates sent from paid and excludes exemptions; totals are net', () => {
    const rows = [
      row({ adjustments: [{ fetDelta: -25 }] }),
      row({ reportedAt: day('2026-11-14'), irsPaymentId: 'irs' }),
      row({ exempt: true }),
    ];
    expect(tally(rows, day('2026-11-15'), 3, 'month')).toEqual([
      {
        period: '2026-11',
        count: 2,
        collected: 725,
        pending: 350,
        ready: 350,
        sent: 375,
        outstanding: 350,
      },
    ]);
    expect(tally(rows, day('2026-11-15'), 3, 'quarter')[0].period).toBe(
      '2026-Q4',
    );
  });
  it('digests only exact warning day, due day, and every overdue day while unsent', () => {
    expect(
      fetDigests(
        [row(), row({ exempt: true }), row({ reportedAt: day('2026-11-10') })],
        day('2026-11-12'),
        3,
      ),
    ).toEqual([{ stage: 'DUE_SOON', count: 1, amount: 375 }]);
    expect(fetDigests([row()], day('2026-11-13'), 3)).toEqual([]);
    expect(fetDigests([row()], day('2026-11-15'), 3)[0].stage).toBe('DUE');
    expect(fetDigests([row()], day('2026-11-16'), 3)[0].stage).toBe('OVERDUE');
    expect(fetDigests([row()], day('2026-11-17'), 3)[0].stage).toBe('OVERDUE');
  });
});
