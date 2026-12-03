import { FetService } from '../fet/fet.service.js';
import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ClientsService } from '../clients/clients.service.js';
import { ReceivablesService } from '../receivables/receivables.service.js';
import { OperatorPaymentsService } from '../operator-payments/operator-payments.service.js';
import { QuotesService } from '../quotes/quotes.service.js';
import { NotificationKind } from '../../generated/prisma/enums.js';
import { formatTime } from '../email-templates/email.merge.js';
import { nowIn } from '../../common/dates/time-zone.js';
import {
  addDays,
  calendarKey,
  companyToday,
  followUpWindow,
  paymentReminderKey,
  paymentStage,
  quoteInWarningWindow,
} from '../../common/dates/reminders.js';

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  constructor(
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly clients: ClientsService,
    private readonly invoices: ReceivablesService,
    private readonly bills: OperatorPaymentsService,
    private readonly quotes: QuotesService,
    private readonly fet: FetService,
  ) {}

  async run(now: Date): Promise<void> {
    try {
      const settings = await this.settings.read();
      const zone = settings.companyTimeZone;
      const today = companyToday(now, zone);
      const step = async (
        kind: string,
        enabled: boolean,
        work: () => Promise<void>,
      ) => {
        if (!enabled) return;
        try {
          await work();
        } catch {
          this.logger.warn(`Reminder kind=${kind} failed count=1`);
        }
      };
      await step('FET', settings.fetReminders, async () => {
        const digests = await this.fet.remindable(today, settings.fetWarningDays);
        const recipients = await this.notifications.fetViewers();
        for (const digest of digests) {
          const suffix = digest.stage === 'DUE_SOON' ? `due in ${settings.fetWarningDays} days` : digest.stage === 'DUE' ? 'due today' : 'overdue and not sent to the accountant';
          await this.notifications.notify(recipients, {
            kind: digest.stage === 'DUE_SOON' ? NotificationKind.FET_DUE_SOON : digest.stage === 'DUE' ? NotificationKind.FET_DUE : NotificationKind.FET_OVERDUE,
            title: `${digest.count} FET ${digest.count === 1 ? 'entry' : 'entries'} ${suffix}`,
            body: digest.amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' }),
            link: `/dashboard/fet-accounting?stage=${digest.stage === 'DUE_SOON' ? 'DUE_SOON' : 'READY'}`,
            dedupeKey: `fet:${digest.stage}:${calendarKey(today)}`,
          });
        }
      });
      await step('FOLLOW_UP_DUE', settings.followUpReminders, async () => {
        const { from, to } = followUpWindow(
          now,
          settings.followUpReminderMinutes,
        );
        const rows = await this.clients.followUpsDue(from, to);
        for (const row of rows) {
          if (
            !row.nextFollowUpAt ||
            row.nextFollowUpAt < from ||
            row.nextFollowUpAt > to
          )
            continue;
          const recipients = row.assignedBrokerId
            ? [row.assignedBrokerId]
            : await this.notifications.administrators();
          await this.notifications.notify(recipients, {
            kind: NotificationKind.FOLLOW_UP_DUE,
            title: `Follow up with ${row.name}`,
            body: [
              row.followUpNote?.slice(0, 200),
              `${calendarKey(companyToday(row.nextFollowUpAt, zone))} at ${formatTime(nowIn(zone, row.nextFollowUpAt).time)}`,
            ]
              .filter(Boolean)
              .join(' — '),
            link: `/dashboard/clients/${row.id}`,
            dedupeKey: `follow-up:${row.id}:${row.nextFollowUpAt.toISOString()}`,
          });
        }
      });
      await step('INVOICE_DUE', settings.paymentReminders, async () => {
        const rows = await this.invoices.remindable(
          today,
          settings.paymentReminderDays,
        );
        const admins = await this.notifications.administrators();
        for (const row of rows) {
          const stage = paymentStage(
            row.dueDate,
            today,
            settings.paymentReminderDays,
          );
          if (!stage) continue;
          const overdue = stage.stage.startsWith('overdue:');
          await this.notifications.notify(
            [
              ...new Set([
                ...(row.assignedBrokerId ? [row.assignedBrokerId] : []),
                ...admins,
              ]),
            ],
            {
              kind: overdue
                ? NotificationKind.INVOICE_OVERDUE
                : NotificationKind.INVOICE_DUE,
              title: `${row.number} for ${row.name} ${stage.suffix}`,
              link: `/dashboard/invoices/${row.id}`,
              dedupeKey: paymentReminderKey(
                'invoice',
                row.id,
                row.dueDate,
                stage.stage,
              ),
            },
          );
        }
      });
      await step('OPERATOR_BILL_DUE', settings.paymentReminders, async () => {
        const rows = await this.bills.remindable(
          today,
          settings.paymentReminderDays,
        );
        const payers = await this.notifications.operatorBillPayers();
        for (const row of rows) {
          const stage = paymentStage(
            row.dueDate,
            today,
            settings.paymentReminderDays,
          );
          if (!stage) continue;
          const overdue = stage.stage.startsWith('overdue:');
          await this.notifications.notify(payers, {
            kind: overdue
              ? NotificationKind.OPERATOR_BILL_OVERDUE
              : NotificationKind.OPERATOR_BILL_DUE,
            title: `Bill ${row.number} to ${row.name} ${stage.suffix}`,
            link: `/dashboard/operator-payments?bill=${row.id}`,
            dedupeKey: paymentReminderKey(
              'bill',
              row.id,
              row.dueDate,
              stage.stage,
            ),
          });
        }
      });
      await step('QUOTE_EXPIRING', settings.quoteExpiryReminders, async () => {
        // The largest accepted warning is 24h; tomorrow covers a short DST day.
        const rows = await this.quotes.expiringBetween(
          today,
          addDays(today, 1),
        );
        for (const row of rows) {
          if (
            !row.validUntil ||
            !quoteInWarningWindow(
              row.validUntil,
              now,
              settings.quoteExpiryWarningHours,
              zone,
            )
          )
            continue;
          await this.notifications.notify(
            row.assignedBrokerId
              ? [row.assignedBrokerId]
              : await this.notifications.administrators(),
            {
              kind: NotificationKind.QUOTE_EXPIRING,
              title: `Quote Q-${row.reference} for ${row.name} expires ${calendarKey(row.validUntil)} at 23:59`,
              link: `/dashboard/quotes/${row.id}`,
              dedupeKey: `quote-expiry:${row.id}:${calendarKey(row.validUntil)}`,
            },
          );
        }
      });
    } catch {
      this.logger.warn('Reminder kind=RUN failed count=1');
    }
  }
}
