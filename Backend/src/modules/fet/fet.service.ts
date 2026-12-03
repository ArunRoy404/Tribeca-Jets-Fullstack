import { formatMoney } from '../email-templates/email.merge.js';
import { MailOutcomes } from '../../core/mail/mail.outcomes.js';
import { documentNumber } from '../../common/database/document-number.js';
import {
  toFile,
  EXPORT_CONTENT_TYPES,
  type Column,
} from '../../common/export/tabular.js';
import {
  createPdfDocument,
  drawLetterhead,
  drawDocumentTitle,
  finalizePdf,
  drawSectionHeading,
} from '../../common/pdf/pdf.document.js';
import { drawTable } from '../../common/pdf/pdf.blocks.js';
import { formatPdfMoney } from '../../common/pdf/pdf.format.js';
import {
  reportPeriod,
  reportPeriodLabel,
  snapshotLines,
  reportTotals,
  day,
  type ReportLine,
} from './fet.reports.js';
import type { ReportSelection } from './fet.dto.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import type { z } from 'zod';
import type { Prisma, InvoicePayment } from '../../generated/prisma/client.js';
import { FetAdjustmentKind } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { Action, Module, canDo } from '../../common/authorization/access.js';
import {
  type AuthenticatedUser,
  paginate,
} from '../../common/types/api.types.js';
import {
  ARCHIVE_SELECT,
  archiveData,
  restoreData,
  archiveFilter,
} from '../../common/database/archive.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { orderByField } from '../../common/database/filters.js';
import { fromCents, toCents } from '../../common/money/cents.js';
import { addDays, companyToday } from '../../common/dates/reminders.js';
import {
  invoiceNumber,
  referenceFromSearch,
} from '../receivables/receivables.amounts.js';
import {
  effectiveFetDates,
  allocateFet,
  fetStage,
  netFet,
  tally,
  fetDigests,
} from './fet.amounts.js';
import type {
  QueryFet,
  QueryIrs,
  correctEntrySchema,
  adjustmentSchema,
  irsPaymentSchema,
} from './fet.dto.js';

const ACTOR = {
  select: { id: true, firstName: true, lastName: true },
} as const;
const ADJUSTMENT_SELECT = {
  id: true,
  kind: true,
  fetDelta: true,
  taxableDelta: true,
  effectiveDate: true,
  reason: true,
  reportedAt: true,
  reportedById: true,
  createdAt: true,
  updatedAt: true,
  ...ARCHIVE_SELECT,
} satisfies Prisma.FetAdjustmentSelect;
const ENTRY_SELECT = {
  id: true,
  paymentId: true,
  invoiceId: true,
  tripId: true,
  paidAt: true,
  dueDate: true,
  paymentAmount: true,
  taxableAmount: true,
  fetAmount: true,
  fetRate: true,
  exempt: true,
  exemptReason: true,
  reportedAt: true,
  reportedById: true,
  irsPaymentId: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  ...ARCHIVE_SELECT,
  adjustments: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: ADJUSTMENT_SELECT,
  },
  invoice: { select: { id: true, reference: true, createdAt: true } },
  trip: {
    select: {
      reference: true,
      createdAt: true,
      departureDate: true,
      legs: {
        where: { deletedAt: null },
        orderBy: { sequence: 'asc' },
        select: {
          departureDate: true,
          departureTime: true,
          originAirport: { select: { icao: true, name: true } },
          destinationAirport: { select: { icao: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.FetEntrySelect;
type Entry = Prisma.FetEntryGetPayload<{ select: typeof ENTRY_SELECT }>;
type InvoiceForFet = {
  trip?: { fetRate: { toString(): string } | number } | null;
  id: string;
  clientId: string;
  tripId: string | null;
  amount: { toString(): string } | number;
  fetAmount: { toString(): string } | number;
  fetRate?: { toString(): string } | number | null;
};

@Injectable()
export class FetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    @Optional() private readonly outcomes?: MailOutcomes,
  ) {}

  private unregister?: () => void;
  onModuleInit() {
    this.unregister = this.outcomes?.register(this);
  }
  onModuleDestroy() {
    this.unregister?.();
  }
  async onFailed(_id: string): Promise<void> {
    /* Existing EmailsService notifies the sender. */
  }

  private audit(
    tx: Prisma.TransactionClient,
    actorId: string | null,
    id: string,
    action: string,
    metadata: object = {},
  ) {
    return tx.auditLog.create({
      data: {
        actorId,
        entityType: 'FetEntry',
        entityId: id,
        action: `fet.${action}`,
        metadata,
      },
    });
  }

  /** B12a §3 snapshot exception: one owner keeps unreported entries in step;
   * reported snapshots are never overwritten by a payment correction. Caller owns the transaction.
   */
  async forPayment(
    tx: Prisma.TransactionClient,
    payment: InvoicePayment,
    invoice: InvoiceForFet,
  ) {
    // Serialize allocation for an invoice, including rounding across concurrent payments.
    await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${invoice.id}::uuid FOR UPDATE`;
    const settings = await this.settings.read();
    const payments = await tx.invoicePayment.findMany({
      where: { invoiceId: invoice.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (
      payments
        .filter((p) => !p.deletedAt)
        .reduce((sum, p) => sum + toCents(p.amount), 0) >
      toCents(invoice.amount) + toCents(invoice.fetAmount)
    )
      throw new BadRequestException('Payments cannot exceed the invoice total');
    let paid = 0,
      allocated = 0;
    for (const current of payments) {
      const live = !current.deletedAt;
      const figures = live
        ? allocateFet(
            current.amount,
            invoice.amount,
            invoice.fetAmount,
            paid,
            allocated,
          )
        : { paymentAmount: 0, taxableAmount: 0, fetAmount: 0 };
      if (live) {
        paid += toCents(current.amount);
        allocated += toCents(figures.fetAmount);
      }
      await tx.$queryRaw`SELECT "id" FROM "fet_entries" WHERE "paymentId" = ${current.id}::uuid FOR UPDATE`;
      const entry = await tx.fetEntry.findUnique({
        where: { paymentId: current.id },
        select: { ...ENTRY_SELECT, payment: { select: { paidAt: true } } },
      });
      const actor = payment.updatedById;
      if (!entry) {
        if (!live || toCents(figures.fetAmount) <= 0) continue;
        const rate = invoice.fetRate ?? invoice.trip?.fetRate;
        const created = await tx.fetEntry.create({
          data: {
            paymentId: current.id,
            invoiceId: invoice.id,
            tripId: invoice.tripId,
            clientId: invoice.clientId,
            paidAt: current.paidAt,
            dueDate: addDays(current.paidAt, settings.fetDueDays),
            ...figures,
            fetRate: Number(rate ?? 0),
            createdById: actor,
            updatedById: actor,
          },
        });
        await this.audit(tx, actor, created.id, 'collected');
      } else if (
        entry.reportedAt ||
        entry.adjustments.some((a) => a.kind === 'REOPEN')
      ) {
        // Manual corrections are independent of the payment baseline. Re-syncing
        // another payment must never quietly undo an accountant's correction.
        const automatic = entry.adjustments.filter((a) =>
          a.reason.startsWith('[Payment sync]'),
        );
        const fetDelta = Math.max(
          -netFet(entry),
          toCents(figures.fetAmount) -
            toCents(entry.fetAmount) -
            automatic.reduce((s, a) => s + toCents(a.fetDelta), 0),
        );
        const netTaxable =
          toCents(entry.taxableAmount) +
          entry.adjustments.reduce((s, a) => s + toCents(a.taxableDelta), 0);
        const taxableDelta = Math.max(
          -netTaxable,
          toCents(figures.taxableAmount) -
            toCents(entry.taxableAmount) -
            automatic.reduce((s, a) => s + toCents(a.taxableDelta), 0),
        );
        const lastDate =
          [...automatic].reverse().find((a) => a.kind === 'PAYMENT_DATE')
            ?.effectiveDate ?? entry.paidAt;
        if (fetDelta || taxableDelta) {
          await tx.fetAdjustment.create({
            data: {
              entryId: entry.id,
              kind: live ? FetAdjustmentKind.AMOUNT : FetAdjustmentKind.REFUND,
              fetDelta: fromCents(fetDelta),
              taxableDelta: fromCents(taxableDelta),
              effectiveDate: current.paidAt,
              reason: live
                ? '[Payment sync] amount changed'
                : '[Payment sync] payment withdrawn',
              createdById: actor,
              updatedById: actor,
            },
          });
          await this.audit(tx, actor, entry.id, 'payment_adjusted', {
            paymentId: current.id,
            fetDelta: fromCents(fetDelta),
            taxableDelta: fromCents(taxableDelta),
          });
        }
        if (live && lastDate.getTime() !== current.paidAt.getTime()) {
          await tx.fetAdjustment.create({
            data: {
              entryId: entry.id,
              kind: FetAdjustmentKind.PAYMENT_DATE,
              effectiveDate: current.paidAt,
              reason: '[Payment sync] date changed',
              createdById: actor,
              updatedById: actor,
            },
          });
          await this.audit(tx, actor, entry.id, 'payment_date_adjusted');
        }
      } else {
        const archived = !live || toCents(figures.fetAmount) <= 0;
        const changed = entry.deletedAt ? !archived : archived;
        const sameFigures =
          toCents(entry.fetAmount) === toCents(figures.fetAmount) &&
          toCents(entry.taxableAmount) === toCents(figures.taxableAmount) &&
          toCents(entry.paymentAmount) === toCents(figures.paymentAmount) &&
          entry.paidAt.getTime() === current.paidAt.getTime();
        if (!changed && (archived || sameFigures)) continue;

        await tx.fetEntry.update({
          where: { id: entry.id },
          data: {
            ...(archived
              ? entry.deletedAt
                ? {}
                : archiveData(actor!)
              : {
                  ...figures,
                  paidAt: current.paidAt,
                  dueDate:
                    entry.paidAt.getTime() === current.paidAt.getTime()
                      ? entry.dueDate
                      : addDays(
                          current.paidAt,
                          Math.round(
                            (entry.dueDate.getTime() - entry.paidAt.getTime()) /
                              86400000,
                          ),
                        ),
                  ...(entry.deletedAt ? restoreData(actor!) : {}),
                }),
            updatedById: actor,
          },
        });
        await this.audit(
          tx,
          actor,
          entry.id,
          archived
            ? 'withdrawn'
            : entry.deletedAt
              ? 'restored'
              : 'payment_synced',
        );
      }
    }
  }

  private namesAllowed(user: AuthenticatedUser) {
    return canDo(user.access, Module.CLIENTS, Action.VIEW);
  }
  private select(user: AuthenticatedUser) {
    return {
      ...ENTRY_SELECT,
      ...(this.namesAllowed(user)
        ? {
            clientId: true as const,
            client: {
              select: {
                id: true as const,
                firstName: true as const,
                lastName: true as const,
                companyName: true as const,
              },
            },
            trip: {
              select: { ...ENTRY_SELECT.trip.select, assignedBroker: ACTOR },
            },
          }
        : {}),
    };
  }
  private async where(
    user: AuthenticatedUser,
    query: QueryFet,
    today: Date,
    warning: number,
  ): Promise<Prisma.FetEntryWhereInput> {
    if ((query.clientId || query.brokerId) && !this.namesAllowed(user))
      throw new ForbiddenException(
        'Client and broker filters need Clients · View',
      );
    const where: Prisma.FetEntryWhereInput = {
      ...archiveFilter(query.archived),
      ...(query.clientId ? { clientId: query.clientId } : {}),
      ...(query.brokerId ? { trip: { assignedBrokerId: query.brokerId } } : {}),
      ...(query.reported === undefined
        ? {}
        : { reportedAt: query.reported ? { not: null } : null }),
      ...(query.paidToIrs === undefined
        ? {}
        : { irsPaymentId: query.paidToIrs ? { not: null } : null }),
      ...(query.exempt === undefined ? {} : { exempt: query.exempt }),
      ...(query.search
        ? {
            OR: [
              {
                invoice: { reference: referenceFromSearch(query.search) ?? -1 },
              },
              { notes: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    if (query.stage || query.from || query.to) {
      const rows = await this.prisma.fetEntry.findMany({
        where,
        select: {
          id: true,
          exempt: true,
          reportedAt: true,
          paidAt: true,
          dueDate: true,
          adjustments: {
            where: { deletedAt: null },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { kind: true, effectiveDate: true, fetDelta: true },
          },
        },
      });
      where.id = {
        in: rows
          .filter((r) => {
            const date = effectiveFetDates(r)[query.dateField];
            return (
              (!query.stage || fetStage(r, today, warning) === query.stage) &&
              (!query.from || date >= query.from) &&
              (!query.to || date <= query.to)
            );
          })
          .map((r) => r.id),
      };
    }
    return where;
  }
  private view(row: Entry, today: Date, warning: number) {
    return {
      ...row,
      invoiceNumber: invoiceNumber(
        row.invoice.reference,
        row.invoice.createdAt,
      ),
      snapshotPaidAt: row.paidAt,
      snapshotDueDate: row.dueDate,
      ...effectiveFetDates(row),
      paymentAmount: Number(row.paymentAmount),
      taxableAmount: Number(row.taxableAmount),
      fetAmount: Number(row.fetAmount),
      fetRate: Number(row.fetRate),
      netFet: fromCents(netFet(row)),
      netTaxable: fromCents(
        toCents(row.taxableAmount) +
          row.adjustments.reduce((s, a) => s + toCents(a.taxableDelta), 0),
      ),
      stage: fetStage(row, today, warning),
      collected: !row.deletedAt,
      reported: !!row.reportedAt,
      paidToIrs: !!row.irsPaymentId,
    };
  }
  async findAll(user: AuthenticatedUser, query: QueryFet) {
    const s = await this.settings.read(),
      today = companyToday(new Date(), s.companyTimeZone);
    const where = await this.where(user, query, today, s.fetWarningDays);
    const [rows, total] = await Promise.all([
      this.prisma.fetEntry.findMany({
        where,
        ...toPrismaPagination(query),
        orderBy: [orderByField(query.sortBy, query.sortOrder), { id: 'desc' }],
        select: this.select(user),
      }),
      this.prisma.fetEntry.count({ where }),
    ]);
    return paginate(
      rows.map((r) => this.view(r, today, s.fetWarningDays)),
      total,
      query.page,
      query.limit,
    );
  }
  async summary(user: AuthenticatedUser, query: QueryFet) {
    const s = await this.settings.read(),
      today = companyToday(new Date(), s.companyTimeZone);
    const rows = await this.prisma.fetEntry.findMany({
      where: await this.where(user, query, today, s.fetWarningDays),
      select: ENTRY_SELECT,
    });
    return {
      period: query.period,
      timeZone: s.companyTimeZone,
      buckets: tally(rows, today, s.fetWarningDays, query.period),
    };
  }
  async findOne(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.fetEntry.findUnique({
      where: { id },
      select: this.select(user),
    });
    if (!row) throw new NotFoundException('FET entry not found');
    const s = await this.settings.read();
    // Audit metadata can contain personal notes, but these events are FET-only.
    const audit = await this.prisma.auditLog.findMany({
      where: { entityType: 'FetEntry', entityId: id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, action: true, createdAt: true },
    });
    return {
      ...this.view(
        row,
        companyToday(new Date(), s.companyTimeZone),
        s.fetWarningDays,
      ),
      audit,
    };
  }
  private async live(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT "id" FROM "fet_entries" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const row = await tx.fetEntry.findFirst({
      where: { id, deletedAt: null },
      select: ENTRY_SELECT,
    });
    if (!row) throw new NotFoundException('Live FET entry not found');
    return row;
  }
  async correct(
    user: AuthenticatedUser,
    id: string,
    input: z.infer<typeof correctEntrySchema>,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.live(tx, id);
      if (row.reportedAt || row.adjustments.some((a) => a.kind === 'REOPEN'))
        throw new ConflictException(
          'This is a frozen snapshot; add an adjustment instead',
        );
      const exempt = input.exempt ?? row.exempt;
      const reason =
        input.exemptReason === undefined
          ? row.exemptReason
          : input.exemptReason;
      if (exempt && !reason)
        throw new BadRequestException('An exemption needs a reason');
      await tx.fetEntry.update({
        where: { id },
        data: {
          ...input,
          ...(input.exempt === false ? { exemptReason: null } : {}),
          updatedById: user.id,
        },
      });
      await this.audit(tx, user.id, id, 'corrected', {
        fields: Object.keys(input),
      });
    });
    return this.findOne(user, id);
  }
  async report(user: AuthenticatedUser, id: string, note: string) {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.live(tx, id);
      if (row.reportedAt)
        throw new ConflictException('This entry is already reported');
      await tx.fetEntry.update({
        where: { id },
        data: {
          reportedAt: new Date(),
          reportedById: user.id,
          updatedById: user.id,
        },
      });
      await this.audit(tx, user.id, id, 'reported_manually', { note });
    });
    return this.findOne(user, id);
  }
  async adjust(
    user: AuthenticatedUser,
    id: string,
    input: z.infer<typeof adjustmentSchema>,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.live(tx, id);
      if (input.reason.startsWith('[Payment sync]'))
        throw new BadRequestException(
          'That reason prefix is reserved for automatic payment corrections',
        );
      if (!row.reportedAt && !row.adjustments.some((a) => a.kind === 'REOPEN'))
        throw new BadRequestException(
          'Correct the payment for an unreported entry',
        );
      if (
        input.kind === 'EXEMPT' &&
        input.exempt !== false &&
        input.reason.length > 300
      )
        throw new BadRequestException(
          'An exemption reason must be at most 300 characters',
        );
      const financial = ['AMOUNT', 'REFUND', 'EXEMPT'].includes(input.kind);
      if (!financial && (input.fetDelta || input.taxableDelta))
        throw new BadRequestException(
          'Only amount, refund or exemption corrections carry money',
        );
      if (
        input.kind === 'AMOUNT' &&
        input.fetDelta === undefined &&
        input.taxableDelta === undefined
      )
        throw new BadRequestException('Enter a correction amount');
      let fetDelta = input.fetDelta ?? 0,
        taxableDelta = input.taxableDelta ?? 0;
      if (input.kind === 'EXEMPT')
        fetDelta =
          input.exempt === false
            ? (input.fetDelta ??
              -Number(
                [...row.adjustments].reverse().find((a) => a.kind === 'EXEMPT')
                  ?.fetDelta ?? 0,
              ))
            : fromCents(-netFet(row));
      if (input.kind === 'REFUND' && fetDelta >= 0)
        throw new BadRequestException(
          'A refund needs a negative FET correction',
        );
      if (netFet(row) + toCents(fetDelta) < 0)
        throw new BadRequestException(
          'A correction cannot make net FET negative',
        );
      const { exempt, ...fields } = input;
      if (input.kind !== 'EXEMPT' && exempt !== undefined)
        throw new BadRequestException(
          'The exemption flag belongs only to EXEMPT corrections',
        );
      await tx.fetAdjustment.create({
        data: {
          ...fields,
          fetDelta,
          taxableDelta,
          entryId: id,
          createdById: user.id,
          updatedById: user.id,
        },
      });
      if (input.kind === 'REOPEN' || input.kind === 'EXEMPT')
        await tx.fetEntry.update({
          where: { id },
          data: {
            ...(input.kind === 'REOPEN'
              ? { reportedAt: null, reportedById: null }
              : {
                  exempt: exempt !== false,
                  exemptReason: exempt === false ? null : input.reason,
                }),
            updatedById: user.id,
          },
        });
      await this.audit(tx, user.id, id, 'adjusted', {
        kind: input.kind,
        reason: input.reason,
        fetDelta,
        taxableDelta,
      });
    });
    return this.findOne(user, id);
  }
  async pay(user: AuthenticatedUser, input: z.infer<typeof irsPaymentSchema>) {
    const id = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.fetEntry.findMany({
        where: {
          id: { in: input.entryIds },
          deletedAt: null,
          irsPaymentId: null,
          exempt: false,
        },
        select: ENTRY_SELECT,
      });
      if (rows.length !== input.entryIds.length)
        throw new BadRequestException(
          'Choose live, non-exempt entries not already paid to IRS',
        );
      const { entryIds, ...data } = input;
      const payment = await tx.fetIrsPayment.create({
        data: { ...data, createdById: user.id, updatedById: user.id },
      });
      const updated = await tx.fetEntry.updateMany({
        where: {
          id: { in: entryIds },
          irsPaymentId: null,
          exempt: false,
          deletedAt: null,
        },
        data: { irsPaymentId: payment.id, updatedById: user.id },
      });
      if (updated.count !== rows.length)
        throw new ConflictException(
          'An entry was paid by another person; reload and try again',
        );
      for (const row of rows)
        await this.audit(tx, user.id, row.id, 'paid_to_irs', {
          irsPaymentId: payment.id,
        });
      return payment.id;
    });
    return this.irsPayment(id);
  }
  async irsPayment(id: string) {
    const row = await this.prisma.fetIrsPayment.findUnique({
      where: { id },
      select: {
        id: true,
        paidAt: true,
        amount: true,
        reference: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
        ...ARCHIVE_SELECT,
        entries: { select: ENTRY_SELECT },
      },
    });
    if (!row) throw new NotFoundException('IRS payment not found');
    let entries = row.entries;
    if (row.deletedAt) {
      const history = await this.prisma.auditLog.findMany({
        where: {
          action: 'fet.irs_payment_archived',
          metadata: { path: ['irsPaymentId'], equals: id },
        },
        select: { entityId: true },
      });
      const ids = [
        ...new Set(history.flatMap((a) => (a.entityId ? [a.entityId] : []))),
      ];
      entries = await this.prisma.fetEntry.findMany({
        where: { id: { in: ids } },
        select: ENTRY_SELECT,
      });
    }
    const entryFet = entries.reduce((sum, e) => sum + netFet(e), 0);
    return {
      ...row,
      amount: Number(row.amount),
      entries: entries.map((e) => ({
        id: e.id,
        fetAmount: fromCents(netFet(e)),
      })),
      entryFet: fromCents(entryFet),
      difference: fromCents(toCents(row.amount) - entryFet),
    };
  }
  async irsPayments(query: QueryIrs) {
    const where = archiveFilter(query.archived);
    const [rows, total] = await Promise.all([
      this.prisma.fetIrsPayment.findMany({
        where,
        ...toPrismaPagination(query),
        orderBy: [{ createdAt: query.sortOrder }, { id: 'desc' }],
        select: {
          id: true,
          paidAt: true,
          amount: true,
          reference: true,
          notes: true,
          createdAt: true,
          ...ARCHIVE_SELECT,
        },
      }),
      this.prisma.fetIrsPayment.count({ where }),
    ]);
    return paginate(
      await Promise.all(
        rows.map(async (r) => {
          const detail = await this.irsPayment(r.id);
          return {
            ...r,
            amount: Number(r.amount),
            entryFet: detail.entryFet,
            difference: detail.difference,
          };
        }),
      ),
      total,
      query.page,
      query.limit,
    );
  }
  async archiveIrs(user: AuthenticatedUser, id: string, restore = false) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "fet_irs_payments" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const payment = await tx.fetIrsPayment.findUnique({
        where: { id },
        select: {
          id: true,
          deletedAt: true,
          entries: { select: { id: true } },
        },
      });
      if (!payment) throw new NotFoundException('IRS payment not found');
      if (restore !== !!payment.deletedAt)
        throw new ConflictException(
          restore
            ? 'IRS payment is already live'
            : 'IRS payment is already archived',
        );
      let ids = payment.entries.map((e) => e.id);
      if (restore) {
        const history = await tx.auditLog.findMany({
          where: {
            action: 'fet.irs_payment_archived',
            metadata: { path: ['irsPaymentId'], equals: id },
          },
          select: { entityId: true },
        });
        ids = [
          ...new Set(history.flatMap((a) => (a.entityId ? [a.entityId] : []))),
        ];
        if (!ids.length)
          throw new ConflictException(
            'The original IRS payment links could not be recovered from its audit history',
          );
        const available = await tx.fetEntry.count({
          where: { id: { in: ids }, irsPaymentId: null },
        });
        if (available !== ids.length)
          throw new ConflictException(
            'An entry is linked to another IRS payment',
          );
      }
      await tx.fetIrsPayment.update({
        where: { id },
        data: {
          ...(restore ? restoreData(user.id) : archiveData(user.id)),
          updatedById: user.id,
        },
      });
      const relinked = await tx.fetEntry.updateMany({
        where: { id: { in: ids }, irsPaymentId: restore ? null : id },
        data: { irsPaymentId: restore ? id : null, updatedById: user.id },
      });
      if (relinked.count !== ids.length)
        throw new ConflictException(
          'An entry was linked elsewhere; reload IRS history',
        );
      for (const entryId of ids)
        await this.audit(
          tx,
          user.id,
          entryId,
          restore ? 'irs_payment_restored' : 'irs_payment_archived',
          { irsPaymentId: id },
        );
    });
    return this.irsPayment(id);
  }
  async remindable(today: Date, warning: number) {
    const rows = await this.prisma.fetEntry.findMany({
      where: {
        deletedAt: null,
        exempt: false,
        reportedAt: null,
      },
      select: ENTRY_SELECT,
    });
    return fetDigests(rows, today, warning);
  }
  async reportDefaults() {
    const s = await this.settings.read();
    return {
      accountantName: s.accountantName,
      accountantEmail: s.accountantEmail,
      accountantCc: s.accountantCc,
      fetReportSubject: s.fetReportSubject,
      fetReportBody: s.fetReportBody,
      fetReportPeriod: s.fetReportPeriod,
    };
  }
  // Auto-sending is deliberately absent (Ari, 19 Nov item 13).
  async generate(actor: AuthenticatedUser, selection: ReportSelection) {
    const period = reportPeriod(selection);
    const report = await this.prisma.$transaction(async (tx) => {
      const entries = await tx.fetEntry.findMany({
        where: {
          OR: [
            { deletedAt: null, exempt: false, reportedAt: null },
            { adjustments: { some: { deletedAt: null, reportedAt: null } } },
          ],
          ...('entryIds' in selection
            ? { id: { in: selection.entryIds } }
            : {}),
        },
        select: ENTRY_SELECT,
        orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
      });
      if ('entryIds' in selection) {
        const refused = selection.entryIds.filter(
          (id) =>
            !entries.some(
              (e) => e.id === id && !e.reportedAt && !e.exempt && !e.deletedAt,
            ),
        );
        if (refused.length)
          throw new BadRequestException(
            `Entries unavailable or already reported: ${refused.join(', ')}`,
          );
      }
      const selected = entries.filter((e) => {
        const date = effectiveFetDates(e).paidAt;
        return (
          (!period.from || date >= period.from) &&
          (!period.to || date <= period.to)
        );
      });
      const lines = snapshotLines(selected);
      if (!lines.length)
        throw new BadRequestException(`Nothing to report for ${period.label}`);
      const [sequence] = await tx.$queryRaw<
        { n: bigint }[]
      >`SELECT nextval('fet_report_number_seq') AS n`;
      const number = documentNumber('FET', Number(sequence!.n), new Date());
      const row = await tx.fetReport.create({
        data: {
          number,
          periodKind: period.kind,
          periodFrom: period.from,
          periodTo: period.to,
          ...reportTotals(lines),
          lines: lines as unknown as Prisma.InputJsonValue,
          createdById: actor.id,
          updatedById: actor.id,
          items: {
            create: lines.map((l) => ({
              ...(l.type === 'ENTRY'
                ? { entryId: l.id }
                : { adjustmentId: l.id }),
              createdById: actor.id,
            })),
          },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityType: 'FetReport',
          entityId: row.id,
          action: 'fet.report_generated',
          metadata: { number, entryCount: row.entryCount },
        },
      });
      return row;
    });
    return this.reportDetail(report.id);
  }
  async reports(query: QueryIrs) {
    const where = archiveFilter(query.archived);
    const [rows, total] = await Promise.all([
      this.prisma.fetReport.findMany({
        where,
        ...toPrismaPagination(query),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: REPORT_SELECT,
      }),
      this.prisma.fetReport.count({ where }),
    ]);
    return paginate(rows.map(reportView), total, query.page, query.limit);
  }
  async reportDetail(id: string) {
    const row = await this.prisma.fetReport.findUnique({
      where: { id },
      select: { ...REPORT_SELECT, lines: true },
    });
    if (!row) throw new NotFoundException('FET report not found');
    return reportView(row);
  }
  async archiveReport(actor: AuthenticatedUser, id: string, restore = false) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "fet_reports" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const row = await tx.fetReport.findUnique({
        where: { id },
        select: {
          sentAt: true,
          deletedAt: true,
          emails: {
            where: { status: { in: ['SENT', 'QUEUED'] } },
            select: { id: true },
          },
        },
      });
      if (!row) throw new NotFoundException('FET report not found');
      if (row.sentAt || row.emails.length)
        throw new BadRequestException(
          'A sent or queued report cannot be archived or restored',
        );
      if (restore !== !!row.deletedAt)
        throw new BadRequestException(
          restore ? 'Report is already live' : 'Report is already archived',
        );
      await tx.fetReport.update({
        where: { id },
        data: {
          ...(restore ? restoreData(actor.id) : archiveData(actor.id)),
          updatedById: actor.id,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityType: 'FetReport',
          entityId: id,
          action: restore ? 'fet.report_restored' : 'fet.report_archived',
        },
      });
    });
    return this.reportDetail(id);
  }
  /** Called only after the worker durably writes SENT. Conditional stamps preserve the first acceptance. */
  async onSent(emailMessageId: string) {
    await this.prisma.$transaction(async (tx) => {
      const email = await tx.emailMessage.findUnique({
        where: { id: emailMessageId },
        select: {
          fetReportId: true,
          status: true,
          createdById: true,
          toEmail: true,
        },
      });
      if (!email?.fetReportId || email.status !== 'SENT') return;
      const id = email.fetReportId;
      await tx.$queryRaw`SELECT "id" FROM "fet_reports" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const report = await tx.fetReport.findUniqueOrThrow({
        where: { id },
        select: {
          sentAt: true,
          fetTotal: true,
          items: { select: { entryId: true, adjustmentId: true } },
        },
      });
      if (!report.sentAt) {
        const time = new Date();
        await tx.fetReport.update({
          where: { id },
          data: {
            sentAt: time,
            sentById: email.createdById,
            updatedById: email.createdById,
          },
        });
        const entryIds = report.items.flatMap((i) =>
          i.entryId ? [i.entryId] : [],
        );
        const adjustmentIds = report.items.flatMap((i) =>
          i.adjustmentId ? [i.adjustmentId] : [],
        );
        const data = {
          reportedAt: time,
          reportedById: email.createdById,
          updatedById: email.createdById,
        };
        await tx.fetEntry.updateMany({
          where: { id: { in: entryIds }, reportedAt: null },
          data,
        });
        await tx.fetAdjustment.updateMany({
          where: { id: { in: adjustmentIds }, reportedAt: null },
          data,
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: email.createdById,
          entityType: 'FetReport',
          entityId: id,
          action: 'fet.report_sent',
          metadata: {
            emailMessageId,
            recipient: email.toEmail,
            total: Number(report.fetTotal),
          },
        },
      });
    });
  }
  async renderReportPdf(id: string) {
    const report = await this.reportDetail(id);
    const brand = await this.settings.documentBranding();
    const doc = createPdfDocument({
      title: report.number,
      companyName: brand.companyName,
      layout: 'landscape',
    });
    drawLetterhead(doc, brand);
    drawDocumentTitle(doc, {
      eyebrow: 'FET report',
      title: report.number,
      subtitle: report.period,
      dateLabel: `Generated ${day(report.createdAt)}`,
    });
    const lines = report.lines as unknown as ReportLine[];
    drawSectionHeading(doc, 'Entries');
    drawTable(
      doc,
      REPORT_COLUMNS.slice(1, 9).map((c) => ({
        header: c.header,
        width: c.width ?? 1,
      })),
      lines
        .filter((l) => l.type === 'ENTRY')
        .map((l) => REPORT_COLUMNS.slice(1, 9).map((c) => reportCell(c, l))),
    );
    drawSectionHeading(doc, 'Adjustments');
    const columns = [
      REPORT_COLUMNS[1]!,
      REPORT_COLUMNS[2]!,
      ...REPORT_COLUMNS.slice(9),
      REPORT_COLUMNS[6]!,
      REPORT_COLUMNS[7]!,
    ];
    drawTable(
      doc,
      columns.map((c) => ({ header: c.header, width: c.width ?? 1 })),
      lines
        .filter((l) => l.type === 'ADJUSTMENT')
        .map((l) => columns.map((c) => reportCell(c, l))),
    );
    drawSectionHeading(
      doc,
      `Grand totals: taxable ${formatPdfMoney(report.taxableTotal)} · FET ${formatPdfMoney(report.fetTotal)} · ${report.entryCount} ${report.entryCount === 1 ? 'entry' : 'entries'}`,
    );
    return {
      body: await finalizePdf(doc, brand, report.number),
      filename: `${report.number}.pdf`,
    };
  }
  async reportFile(id: string, format: 'pdf' | 'xlsx' | 'csv') {
    if (format === 'pdf')
      return {
        ...(await this.renderReportPdf(id)),
        contentType: 'application/pdf',
      };
    const report = await this.reportDetail(id);
    const kind = format === 'xlsx' ? 'XLSX' : 'CSV';
    return {
      body: await toFile(
        kind,
        REPORT_COLUMNS.map((column): Column<ReportLine | null> => ({
          ...column,
          value: (line) =>
            line
              ? column.value(line)
              : column.header === 'Taxable'
                ? report.taxableTotal
                : column.header === 'FET'
                  ? report.fetTotal
                  : column.header === 'Type'
                    ? 'TOTAL'
                    : null,
        })),
        [...(report.lines as unknown as ReportLine[]), null],
        report.number,
      ),
      filename: `${report.number}.${format}`,
      contentType: EXPORT_CONTENT_TYPES[kind],
    };
  }
}

const REPORT_SELECT = {
  id: true,
  number: true,
  periodKind: true,
  periodFrom: true,
  periodTo: true,
  entryCount: true,
  taxableTotal: true,
  fetTotal: true,
  sentAt: true,
  sentById: true,
  createdAt: true,
  updatedAt: true,
  createdById: true,
  createdBy: ACTOR,
  ...ARCHIVE_SELECT,
  emails: {
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      toEmail: true,
      toName: true,
      cc: true,
      createdAt: true,
      status: true,
      error: true,
      createdBy: ACTOR,
    },
  },
} satisfies Prisma.FetReportSelect;
function reportView<
  T extends Prisma.FetReportGetPayload<{ select: typeof REPORT_SELECT }>,
>(r: T) {
  return {
    ...r,
    period: reportPeriodLabel(r),
    taxableTotal: Number(r.taxableTotal),
    fetTotal: Number(r.fetTotal),
    sends: r.emails,
  };
}
const REPORT_COLUMNS: Column<ReportLine>[] = [
  { header: 'Type', value: (l) => l.type },
  { header: 'Trip number', value: (l) => l.tripNumber },
  { header: 'Invoice number', value: (l) => l.invoiceNumber },
  { header: 'Leg dates and airports', value: (l) => l.legs, width: 3 },
  { header: 'Payment date', value: (l) => l.paymentDate },
  {
    header: 'Payment amount',
    value: (l) => l.paymentAmount,
    numberFormat: '#,##0.00',
  },
  { header: 'Taxable', value: (l) => l.taxable, numberFormat: '#,##0.00' },
  { header: 'FET', value: (l) => l.fet, numberFormat: '#,##0.00' },
  { header: 'Rate', value: (l) => l.rate, numberFormat: '0.00%' },
  { header: 'Kind', value: (l) => l.kind },
  { header: 'Effective date', value: (l) => l.effectiveDate },
  { header: 'Reason', value: (l) => l.reason, width: 3 },
];

function reportCell(column: Column<ReportLine>, line: ReportLine): string {
  const value = column.value(line);
  if (value === null) return '\u2014';
  if (typeof value === 'number' && column.numberFormat === '#,##0.00')
    return formatMoney(value) ?? '\u2014';
  if (typeof value === 'number' && column.header === 'Rate')
    return `${(value * 100).toFixed(2)}%`;
  return String(value);
}
