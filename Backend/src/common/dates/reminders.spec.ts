import { describe, expect, it } from 'vitest';
import {
  companyToday,
  followUpWindow,
  paymentReminderKey,
  paymentStage,
  quoteExpiry,
  quoteInWarningWindow,
} from './reminders.js';
const day = (value: string) => new Date(`${value}T00:00:00Z`);

describe('money reminder cadence', () => {
  it.each([
    ['2026-12-04', 1, 'coming'],
    ['2026-12-03', 1, 'today'],
    ['2026-12-02', 1, 'overdue:0'],
    ['2026-12-01', 1, null],
    ['2026-11-25', 1, 'overdue:1'],
    ['2026-11-18', 1, 'overdue:2'],
    ['2026-12-04', 0, null],
    ['2026-12-03', 0, 'today'],
    ['2026-12-02', 0, 'overdue:0'],
    ['2026-12-06', 3, 'coming'],
    ['2026-12-05', 3, null],
  ])('due %s, advance %s: %s', (due, ahead, expected) => {
    expect(
      paymentStage(day(due), day('2026-12-03'), ahead)?.stage ?? null,
    ).toBe(expected);
  });
  it('keys preserve the due date and weekly occurrence', () => {
    expect(
      paymentReminderKey('invoice', 'i', day('2026-12-02'), 'overdue:1'),
    ).toBe('invoice:i:overdue:2026-12-02:1');
    expect(paymentReminderKey('bill', 'b', day('2026-12-03'), 'today')).toBe(
      'bill:b:today:2026-12-03',
    );
  });
});

describe('company calendar and catch-up', () => {
  it('today uses the company day across a UTC boundary', () => {
    expect(
      companyToday(new Date('2026-12-03T02:00:00Z'), 'America/New_York'),
    ).toEqual(day('2026-12-02'));
  });
  it('follow-ups include exactly the last 24 hours and the configured advance', () => {
    const now = new Date('2026-12-03T10:00:00Z');
    expect(followUpWindow(now, 15)).toEqual({
      from: new Date('2026-12-02T10:00:00Z'),
      to: new Date('2026-12-03T10:15:00Z'),
    });
    expect(followUpWindow(now, 0).to).toEqual(now);
  });
  it.each([
    ['2026-03-07', '2026-03-08T04:59:59.999Z'],
    ['2026-03-08', '2026-03-09T03:59:59.999Z'],
    ['2026-10-31', '2026-11-01T03:59:59.999Z'],
    ['2026-11-01', '2026-11-02T04:59:59.999Z'],
  ])('expiry on %s follows DST', (date, expiry) => {
    expect(quoteExpiry(day(date), 'America/New_York')).toEqual(
      new Date(expiry),
    );
  });
  it('warns at the threshold, never at or after expiry', () => {
    const date = day('2026-03-08');
    const end = quoteExpiry(date, 'America/New_York').getTime();
    const check = (offset: number) =>
      quoteInWarningWindow(date, new Date(end + offset), 4, 'America/New_York');
    expect(check(-4 * 3_600_000 - 1)).toBe(false);
    expect(check(-4 * 3_600_000)).toBe(true);
    expect(check(-1)).toBe(true);
    expect(check(0)).toBe(false);
    expect(check(24 * 3_600_000)).toBe(false);
  });
});
