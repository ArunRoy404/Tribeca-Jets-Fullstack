import { Action, canDo, Module, resolveAccess } from '../../common/authorization/access.js';
import { SettingsService } from '../settings/settings.service.js';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { MailService } from '../../core/mail/mail.service.js';
import {
  paginate,
  type AuthenticatedUser,
  type Paginated,
} from '../../common/types/api.types.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { orderByField } from '../../common/database/filters.js';
import {
  NotificationKind,
  UserRole,
  UserStatus,
} from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { QueryNotificationsInput } from './dto/notification.dto.js';

const NOTIFICATION_SELECT = {
  id: true,
  kind: true,
  title: true,
  body: true,
  link: true,
  readAt: true,
  createdAt: true,
  createdBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.NotificationSelect;

/** What the bell and the email say about one event. */
export interface Notice {
  dedupeKey?: string;
  kind: NotificationKind;
  title: string;
  body?: string | null;
  /** An app path ("/dashboard/trips/…"); the email makes it absolute. */
  link?: string | null;
  /** Facts for the email's details table — the in-app notice shows `body`. */
  details?: { label: string; value: string }[];
  /** Who caused it; null for the system. */
  actorId?: string | null;
  /**
   * Recipients who get the notice in their bell but **no email**, because
   * they were just emailed about the same event — an approver who got the
   * "approval required" email is not sent "trip booked" as well.
   */
  noEmailFor?: string[];
}

/** The small label above an email's heading, per kind. */
const EYEBROWS: Record<NotificationKind, string> = {
  REIMBURSEMENT_SUBMITTED: 'Expense submitted', REIMBURSEMENT_DECIDED: 'Expense decision', REIMBURSEMENT_PAID: 'Expense reimbursed',
  TRIP_TRANSFER_REQUESTED: 'Trip transfer requested', TRIP_TRANSFER_DECIDED: 'Trip transfer decision',
  FET_DUE_SOON: 'FET due soon', FET_DUE: 'FET due today', FET_OVERDUE: 'FET overdue',
  [NotificationKind.FOLLOW_UP_DUE]: 'Follow-up due',
  [NotificationKind.INVOICE_DUE]: 'Invoice due',
  [NotificationKind.INVOICE_OVERDUE]: 'Invoice overdue',
  [NotificationKind.OPERATOR_BILL_DUE]: 'Operator bill due',
  [NotificationKind.OPERATOR_BILL_OVERDUE]: 'Operator bill overdue',
  [NotificationKind.QUOTE_EXPIRING]: 'Quote expiring',
  [NotificationKind.FLIGHT_STATUS]: 'Flight status',

  [NotificationKind.TRIP_APPROVAL_REQUESTED]: 'Approval requested',
  [NotificationKind.TRIP_APPROVAL_DECIDED]: 'Approval decision',
  [NotificationKind.TRIP_ASSIGNED]: 'Trip assigned',
  [NotificationKind.TRIP_BOOKED]: 'Trip booked',
  [NotificationKind.EMAIL_FAILED]: 'Email not delivered',
};

/**
 * Notifications (Feedback B7, R2-N): the one way the system tells a person
 * something happened. A module calls `notify(recipients, notice)`; each
 * active recipient gets a row in their bell and the same notice by email,
 * through the mail queue and the B5 design. A notice that cannot be written
 * or emailed is logged, never thrown: telling people about a booking must
 * never fail the booking.
 *
 * Every read and write here is the caller's own rows, so the routes carry no
 * permission — the same as the signed-in user's own account.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
  ) {}

  // ---- Sending ----------------------------------------------------------

  /**
   * Writes the notice for every active, signed-up recipient and emails each.
   * Duplicates and unknown or inactive ids are dropped. Returns the count and the ids whose
   * email copies were queued.
   */
  async notify(
    recipientIds: string[],
    notice: Notice,
  ): Promise<{ notified: number; emailed: string[] }> {
    try {
      const ids = [...new Set(recipientIds.filter(Boolean))];
      if (!ids.length) return { notified: 0, emailed: [] };
      const people = await this.prisma.user.findMany({
        where: { id: { in: ids }, status: UserStatus.ACTIVE, deletedAt: null },
        select: { id: true, email: true, firstName: true },
      });
      if (!people.length) return { notified: 0, emailed: [] };

      const dataFor = (person: { id: string }) => ({
        recipientId: person.id,
        kind: notice.kind,
        title: notice.title.slice(0, 200),
        body: notice.body ?? null,
        link: notice.link ?? null,
        createdById: notice.actorId ?? null,
        updatedById: notice.actorId ?? null,
      });
      // Per-row inserts let the unique index arbitrate concurrent ticks. Only
      // a successful insert earns an email; an existing key earns neither.
      const inserted: typeof people = [];
      if (notice.dedupeKey !== undefined) {
        // Skip recipients who already hold this key before inserting. The
        // reminder run repeats every five minutes, and relying on the unique
        // violation alone would print a Prisma error line for every one of
        // them on every tick; the catch below is only for a genuine race.
        const existing = await this.prisma.notification.findMany({
          where: { recipientId: { in: people.map((p) => p.id) }, dedupeKey: notice.dedupeKey },
          select: { recipientId: true },
        });
        const held = new Set(existing.map((row) => row.recipientId));
        for (const person of people.filter((p) => !held.has(p.id))) {
          try {
            await this.prisma.notification.create({ data: { ...dataFor(person), dedupeKey: notice.dedupeKey } });
            inserted.push(person);
          } catch (error) {
            if ((error as { code?: string })?.code !== 'P2002') throw error;
          }
        }
      } else {
        await this.prisma.notification.createMany({ data: people.map(dataFor) });
        inserted.push(...people);
      }

      // The email is queued, never sent inside this request; a refusal of one
      // copy is the mail worker's to record, and does not stop the others.
      const emailed: string[] = [];
      const settings = await this.settings.read();
      if (!settings.notificationEmailsEnabled)
        return { notified: inserted.length, emailed };
      const skip = new Set(notice.noEmailFor ?? []);
      for (const person of inserted.filter((p) => !skip.has(p.id))) {
        await this.mail
          .sendNotification(person.email, person.firstName || 'there', {
            eyebrow: EYEBROWS[notice.kind],
            title: notice.title,
            body: notice.body ?? null,
            link: notice.link ?? null,
            details: notice.details,
          })
          .then(() => {
            emailed.push(person.id);
          })
          .catch((error: unknown) =>
            this.logger.warn(
              `Could not queue the ${notice.kind} email: ${error instanceof Error ? error.message : String(error)}`,
            ),
          );
      }
      return { notified: inserted.length, emailed };
    } catch (error) {
      this.logger.error(
        `Could not write the ${notice.kind} notification`,
        error instanceof Error ? error.stack : error,
      );
      return { notified: 0, emailed: [] };
    }
  }

  /**
   * Every active Admin and Super Admin — who a booking notifies (R2-T5). This
   * is "who someone is", read from the stored role, not an authority check.
   * `except` leaves out the person who caused it.
   */
  async administrators(except?: string): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.SUPER_ADMIN, UserRole.ADMIN] },
        status: UserStatus.ACTIVE,
        deletedAt: null,
        ...(except ? { id: { not: except } } : {}),
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  /** Staff able to act on an operator bill, using each person's actual set. */
  async operatorBillPayers(): Promise<string[]> {
    const people = await this.prisma.user.findMany({
      where: { status: UserStatus.ACTIVE, deletedAt: null, role: { not: UserRole.REFERRAL_AGENT } },
      select: { id: true, role: true, permissions: true },
    });
    return people.filter((person) => canDo(resolveAccess(person.role, person.permissions),
      Module.OPERATOR_PAYMENTS, Action.PAY)).map((person) => person.id);
  }

  async fetViewers(): Promise<string[]> {
    const people = await this.prisma.user.findMany({ where: { status: UserStatus.ACTIVE, deletedAt: null }, select: { id: true, role: true, permissions: true } });
    return people.filter(person => canDo(resolveAccess(person.role, person.permissions), Module.FET, Action.VIEW)).map(person => person.id);
  }

  // ---- Reading your own -------------------------------------------------

  async findAll(
    user: AuthenticatedUser,
    query: QueryNotificationsInput,
  ): Promise<Paginated<unknown>> {
    const { skip, take } = toPrismaPagination(query);
    const where: Prisma.NotificationWhereInput = {
      recipientId: user.id,
      ...(query.unread === true
        ? { readAt: null }
        : query.unread === false
          ? { readAt: { not: null } }
          : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        skip,
        take,
        orderBy: [orderByField(query.sortBy, query.sortOrder), { id: 'desc' }],
        select: NOTIFICATION_SELECT,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return paginate(rows, total, query.page, query.limit);
  }

  /** The number on the bell. */
  async unreadCount(user: AuthenticatedUser): Promise<{ unread: number }> {
    const unread = await this.prisma.notification.count({
      where: { recipientId: user.id, readAt: null },
    });
    return { unread };
  }

  /** Marks one of your own read. Someone else's is a 404, never a 403. */
  async markRead(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.notification.findFirst({
      where: { id, recipientId: user.id },
      select: { id: true, readAt: true },
    });
    if (!row) throw new NotFoundException('Notification not found');
    if (row.readAt) {
      return this.prisma.notification.findUniqueOrThrow({
        where: { id },
        select: NOTIFICATION_SELECT,
      });
    }
    return this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date(), updatedById: user.id },
      select: NOTIFICATION_SELECT,
    });
  }

  /** Marks every one of your unread notices read. */
  async markAllRead(user: AuthenticatedUser): Promise<{ updated: number }> {
    const { count } = await this.prisma.notification.updateMany({
      where: { recipientId: user.id, readAt: null },
      data: { readAt: new Date(), updatedById: user.id },
    });
    return { updated: count };
  }
}
