import { momentIn, nowIn } from './time-zone.js';

const DAY = 86_400_000;
export const calendarKey = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY);
export const companyToday = (now: Date, zone: string) =>
  new Date(`${nowIn(zone, now).date}T00:00:00Z`);

/** Calendar dates are UTC labels, never elapsed days in a DST-observing zone. */
export function paymentStage(dueDate: Date, today: Date, daysAhead: number) {
  const days = Math.round((dueDate.getTime() - today.getTime()) / DAY);
  if (days === 0) return { stage: 'today', suffix: 'is due today' };
  if (daysAhead > 0 && days === daysAhead)
    return { stage: 'coming', suffix: `is due on ${calendarKey(dueDate)}` };
  const late = -days;
  if (late >= 1 && (late - 1) % 7 === 0) {
    return {
      stage: `overdue:${Math.floor((late - 1) / 7)}`,
      suffix: `is overdue (due ${calendarKey(dueDate)})`,
    };
  }
  return null;
}

export function followUpWindow(now: Date, minutes: number) {
  return {
    from: new Date(now.getTime() - DAY),
    to: new Date(now.getTime() + minutes * 60_000),
  };
}

/** End of the validity day, resolved at the next midnight to follow DST. */
export function quoteExpiry(validUntil: Date, zone: string): Date {
  const nextMidnight = momentIn(
    calendarKey(addDays(validUntil, 1)),
    '00:00',
    zone,
  );
  if (!nextMidnight) throw new Error('Cannot resolve quote expiry');
  return new Date(nextMidnight.getTime() - 1);
}

export function quoteInWarningWindow(
  validUntil: Date,
  now: Date,
  hours: number,
  zone: string,
) {
  const expiry = quoteExpiry(validUntil, zone).getTime();
  return now.getTime() >= expiry - hours * 3_600_000 && now.getTime() < expiry;
}

/** Shared key shape for the two money reminder consumers. */
export function paymentReminderKey(
  prefix: string,
  id: string,
  dueDate: Date,
  stage: string,
) {
  const date = calendarKey(dueDate);
  const suffix = stage.startsWith('overdue:')
    ? `overdue:${date}:${stage.split(':')[1]}`
    : `${stage}:${date}`;
  return `${prefix}:${id}:${suffix}`;
}
