import { FetService } from '../fet/fet.service.js';
import { addDays } from '../../common/dates/reminders.js';
import type { MarkedSent, SendFailure } from '../../common/email/marked-sent.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import {
  paginate,
  type AuthenticatedUser,
  type Paginated,
} from '../../common/types/api.types.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { bulkResult, type BulkResult } from '../../common/dto/bulk.dto.js';
import {
  equalsAny,
  orderByField,
  searchAcross,
} from '../../common/database/filters.js';
import {
  ARCHIVE_ACTOR_SELECT,
  ARCHIVE_SELECT,
  archiveData,
  archiveFilter,
  restoreData,
} from '../../common/database/archive.js';
import {
  Action,
  Module,
  canDo,
} from '../../common/authorization/access.js';
import { fromCents, toCents } from '../../common/money/cents.js';
import { InvoiceStatus } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ClientsService } from '../clients/clients.service.js';
import { TripsService } from '../trips/trips.service.js';
import { uninvoicedCents } from '../trips/trips.figures.js';
import { SettingsService } from '../settings/settings.service.js';
import { PDF_CONTENT_TYPE } from '../../common/pdf/pdf.document.js';
import { renderInvoicePdf } from '../../common/pdf/pdf.templates.js';
import {
  MovementDirection,
  MovementKind,
  dayRange,
  type Movement,
  type MovementFilter,
  type MovementSlice,
  type MovementTotals,
} from '../../common/money/movements.js';
import {
  standaloneTax,
  InvoiceState,
  collectedTally,
  invoiceFigures,
  invoiceNumber,
  paidCents,
  paymentProblem,
  referenceFromSearch,
  tally,
  todayUtc,
  totalCents,
} from './receivables.amounts.js';
import type {
  CreateInvoiceInput,
  CreatePaymentInput,
  QueryInvoicesInput,
  ReceivableStatsInput,
  UpdateInvoiceInput,
  UpdatePaymentInput,
} from './dto/receivable.dto.js';

const ACTOR_SELECT = {
  select: { id: true, firstName: true, lastName: true, email: true, phone: true },
} satisfies Prisma.UserDefaultArgs;

const CLIENT_SELECT = {
  select: { id: true, firstName: true, lastName: true, companyName: true, email: true, phone: true },
} satisfies Prisma.ClientDefaultArgs;

const TRIP_SELECT = {
  select: {
    id: true,
    reference: true,
    fetRate: true,
    status: true,
    departureDate: true,
    clientId: true,
    assignedBrokerId: true,
    assignedBroker: ACTOR_SELECT,
  },
} satisfies Prisma.TripDefaultArgs;

/** The live payments, newest first — the list reads the latest method from them. */
const LIVE_PAYMENTS = {
  where: { deletedAt: null },
  orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
  select: { id: true, amount: true, paidAt: true, method: true },
} satisfies Prisma.Invoice$paymentsArgs;

const PAYMENT_SELECT = {
  id: true,
  invoiceId: true,
  amount: true,
  paidAt: true,
  method: true,
  reference: true,
  notes: true,
  createdAt: true,
  createdBy: ACTOR_SELECT,
  updatedAt: true,
  ...ARCHIVE_SELECT,
  ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.InvoicePaymentSelect;

const INVOICE_LIST_SELECT = {
  id: true,
  reference: true,
  tripId: true,
  trip: TRIP_SELECT,
  clientId: true,
  client: CLIENT_SELECT,
  amount: true,
  fetAmount: true,
  description: true,
  fetRate: true,
  status: true,
  issuedAt: true,
  dueDate: true,
  notes: true,
  wireInstructions: true,
  payments: LIVE_PAYMENTS,
  createdAt: true,
  createdById: true,
  updatedAt: true,
  updatedById: true,
  ...ARCHIVE_SELECT,
  ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.InvoiceSelect;

/** The detail view extends the list's: the full payment ledger and who typed it. */
const INVOICE_DETAIL_SELECT = {
  ...INVOICE_LIST_SELECT,
  createdBy: ACTOR_SELECT,
  updatedBy: ACTOR_SELECT,
} satisfies Prisma.InvoiceSelect;

type ListRow = Prisma.InvoiceGetPayload<{ select: typeof INVOICE_LIST_SELECT }>;

/** Exactly what an invoice's figures are worked out from. */
const FIGURES_SELECT = {
  id: true,
  amount: true,
  fetAmount: true,
  description: true,
  fetRate: true,
  status: true,
  dueDate: true,
  payments: { where: { deletedAt: null }, select: { amount: true } },
} satisfies Prisma.InvoiceSelect;

const money = (value: Prisma.Decimal) => fromCents(toCents(value));

/** Still owed by the client: what `?open=true` and the dashboard's attention list keep. */
const OPEN_STATES: InvoiceState[] = [InvoiceState.DUE, InvoiceState.PARTIALLY_PAID, InvoiceState.OVERDUE];

/**
 * Receivables (#16, scope §6.14 and §9.3) — what clients owe for their trips,
 * and what has come in.
 *
 * An invoice stores what the client was billed; its payments are a ledger
 * under it. Paid, balance and state are computed on every read in
 * `receivables.amounts.ts`, so withdrawing a mistaken payment moves every
 * figure with it and nothing is left behind to contradict it.
 *
 * Row-level scope is the trip's: a broker reads and bills the invoices on the
 * trips they may see, through `TripsService.visibleWhere`, so the two cannot
 * drift apart.
 */
@Injectable()
export class ReceivablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly trips: TripsService,
    private readonly settings: SettingsService,
    private readonly clients: ClientsService,
    private readonly fet: FetService,
  ) {}

  // ---- Scope ------------------------------------------------------------

  /**
   * A trip invoice follows its trip; a tripless one (Ari Q5) follows its
   * client. **This is an `OR`**: never spread it into a `where` that has an
   * `OR` of its own at the same level — the second silently replaces the
   * first and the scope is gone (AGENTS: "Never spread two `OR`s into one
   * `where`"). Put both in one `AND`, as `findAll` does.
   */
  private scope(user: AuthenticatedUser): Prisma.InvoiceWhereInput {
    // Prisma drops an empty ALL-reach relation filter inside OR; retain the trip branch.
    return { OR: [
      { tripId: { not: null }, trip: this.trips.visibleWhere(user) },
      { tripId: null, client: this.clients.visibleWhere(user) },
    ] };
  }

  /**
   * Archiving an invoice and withdrawing a payment take money off the books,
   * so they are governed by RECEIVABLES · ARCHIVE ("Void invoices / payments").
   */
  private assertMayArchive(user: AuthenticatedUser, what: string): void {
    if (!canDo(user.access, Module.RECEIVABLES, Action.ARCHIVE)) {
      throw new ForbiddenException(`Only an administrator can ${what}.`);
    }
  }

  /** System read: owed, live bills only, including overdue candidates. */
  async remindable(today: Date, daysAhead: number) {
    const rows = await this.prisma.invoice.findMany({
      where: { deletedAt: null, status: InvoiceStatus.SENT, OR: [{ trip: { deletedAt: null } }, { tripId: null }],
        dueDate: { lte: addDays(today, daysAhead) } },
      select: { id: true, reference: true, createdAt: true, dueDate: true, status: true,
        amount: true, fetAmount: true, payments: { where: { deletedAt: null }, select: { amount: true } },
        client: { select: { firstName: true, lastName: true, companyName: true } }, trip: { select: { assignedBrokerId: true } } },
    });
    return rows.map((row) => ({ row, figures: invoiceFigures(row, today) }))
      .filter(({ figures }) => figures.balance > 0)
      .map(({ row, figures }) => ({ id: row.id, number: invoiceNumber(row.reference, row.createdAt),
        dueDate: row.dueDate!, state: figures.state, name: row.client.companyName ?? `${row.client.firstName} ${row.client.lastName}`,
        assignedBrokerId: row.trip?.assignedBrokerId ?? null }));
  }

  /** A bounded calendar slice, under this module's own reach. */
  async dueDates(user: AuthenticatedUser, from: Date, to: Date) {
    const rows = await this.prisma.invoice.findMany({
      where: { deletedAt: null, status: InvoiceStatus.SENT, dueDate: { gte: from, lte: to }, ...this.scope(user) },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }], select: INVOICE_LIST_SELECT,
    });
    return rows.map((row) => this.serialise(row)).filter((row) => row.balance > 0).map((row) => ({
      id: row.id, kind: 'CLIENT_PAYMENT_DUE' as const, date: row.dueDate!, number: row.number,
      name: row.client.companyName ?? `${row.client.firstName} ${row.client.lastName}`, tripReference: row.trip ? `TJ-${row.trip.reference}` : null,
      balance: row.balance,
    }));
  }

  // ---- Shaping ----------------------------------------------------------

  private serialise(row: ListRow) {
    const { payments, ...rest } = row;
    const figures = invoiceFigures({ ...row, payments });
    const latest = payments[0] ?? null;
    return {
      ...rest,
      number: invoiceNumber(row.reference, row.createdAt),
      amount: money(row.amount),
      fetAmount: money(row.fetAmount),
      fetRate: row.fetRate == null ? null : Number(row.fetRate),
      chargeFet: row.fetRate != null,
      total: figures.total,
      paid: figures.paid,
      balance: figures.balance,
      /** Where it stands — computed, never stored. */
      state: figures.state,
      paymentCount: payments.length,
      lastPayment: latest ? { paidAt: latest.paidAt, method: latest.method } : null,
    };
  }

  private serialisePayment(row: Prisma.InvoicePaymentGetPayload<{ select: typeof PAYMENT_SELECT }>) {
    return { ...row, amount: money(row.amount) };
  }

  // ---- Reads ------------------------------------------------------------

  async findAll(user: AuthenticatedUser, query: QueryInvoicesInput): Promise<Paginated<unknown>> {
    const { skip, take } = toPrismaPagination(query);
    const base: Prisma.InvoiceWhereInput = {
      AND: [
        archiveFilter(query.archived),
        this.scope(user),
        equalsAny(query, ['tripId', 'clientId']),
        query.withoutTrip === undefined ? {} : { tripId: query.withoutTrip ? null : { not: null } },
        query.brokerId ? { trip: { assignedBrokerId: query.brokerId } } : {},
        query.search ? this.searchWhere(query.search) : {},
      ],
    };
    // `open` and `state` together must both hold: open AND overdue is overdue,
    // open AND paid is nothing.
    const states = query.open
      ? OPEN_STATES.filter((state) => !query.state || state === query.state)
      : query.state
        ? [query.state]
        : null;
    const where = states ? { AND: [base, await this.stateWhere(base, states)] } : base;

    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        skip,
        take,
        orderBy:
          query.sortBy === 'dueDate' || query.sortBy === 'issuedAt'
            ? [{ [query.sortBy]: { sort: query.sortOrder, nulls: 'last' } }, { reference: 'desc' }]
            : orderByField(query.sortBy, query.sortOrder),
        select: INVOICE_LIST_SELECT,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return paginate(rows.map((row) => this.serialise(row)), total, query.page, query.limit);
  }

  /**
   * The state filter. The state is computed from payments and today's date,
   * so no column can be filtered on: narrow by the stored status first, work
   * each candidate's state out with the same function every read uses, and
   * filter by the ids that match. A list that paged the rows first and
   * filtered the page afterwards would show short pages and a wrong total.
   */
  private async stateWhere(base: Prisma.InvoiceWhereInput, states: InvoiceState[]): Promise<Prisma.InvoiceWhereInput> {
    if (states.length === 0) return { id: { in: [] } };
    const today = todayUtc();
    const storedFor = (state: InvoiceState): Prisma.InvoiceWhereInput =>
      state === InvoiceState.DRAFT
        ? { status: { in: [InvoiceStatus.DRAFT] } }
        : state === InvoiceState.CANCELLED
          ? { status: InvoiceStatus.CANCELLED }
          : state === InvoiceState.OVERDUE
            ? { status: InvoiceStatus.SENT, dueDate: { lt: today } }
            : { status: { in: [InvoiceStatus.SENT, InvoiceStatus.DRAFT] } };
    const candidates = await this.prisma.invoice.findMany({
      where: { AND: [base, { OR: states.map(storedFor) }] },
      select: FIGURES_SELECT,
    });
    const ids = candidates
      .filter((row) => states.includes(invoiceFigures(row, today).state))
      .map((row) => row.id);
    return { id: { in: ids } };
  }

  /**
   * Invoices somebody should chase, for the dashboard's priorities (#24):
   * still owed, and overdue or due before `horizon`. Soonest due first,
   * `take` rows and the full count.
   */
  async attention(user: AuthenticatedUser, horizon: Date, take: number) {
    const base: Prisma.InvoiceWhereInput = {
      deletedAt: null,
      ...this.scope(user),
      status: InvoiceStatus.SENT,
      dueDate: { lt: horizon },
    };
    const where = { AND: [base, await this.stateWhere(base, OPEN_STATES)] };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        take,
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        select: INVOICE_LIST_SELECT,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return { rows: rows.map((row) => this.serialise(row)), total };
  }

  /** "INV-2026-0042", "TJ-1048", the billed client and the trip's client. */
  private searchWhere(term: string): Prisma.InvoiceWhereInput {
    const reference = referenceFromSearch(term);
    const trip = /^TJ-?(\d{1,9})$/i.exec(term.trim())?.[1] ?? null;
    return {
      OR: [
        ...(reference !== null ? [{ reference }] : []),
        ...(trip !== null ? [{ trip: { reference: Number(trip) } }] : []),
        { client: searchAcross(term, ['firstName', 'lastName', 'companyName', 'email']) },
        { trip: { client: searchAcross(term, ['firstName', 'lastName', 'companyName']) } },
        searchAcross(term, ['notes', 'description']),
      ],
    };
  }

  /** Archived invoices included — the Archived tab links here. */
  async findOne(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.invoice.findFirst({
      where: { id, ...this.scope(user) },
      select: INVOICE_DETAIL_SELECT,
    });
    if (!row) throw new NotFoundException('Invoice not found');

    const payments = await this.prisma.invoicePayment.findMany({
      where: { invoiceId: id },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
      select: PAYMENT_SELECT,
    });

    const brand = await this.settings.documentBranding();

    return {
      ...this.serialise(row),
      createdBy: row.createdBy,
      updatedBy: row.updatedBy,
      payments: payments.filter((p) => p.deletedAt === null).map((p) => this.serialisePayment(p)),
      /** Payments taken off the record, with who withdrew them — never erased. */
      withdrawnPayments: payments.filter((p) => p.deletedAt !== null).map((p) => this.serialisePayment(p)),
      wireRemittance: {
        bankName: brand.wireBankName,
        beneficiaryName: brand.wireBeneficiaryName,
        routingNumber: brand.wireRoutingNumber,
        accountNumber: brand.wireAccountNumber,
        swiftBic: brand.wireSwiftBic,
        instructions: row.wireInstructions || brand.wireInstructions,
      },
    };
  }

  /**
   * The tiles, over the caller's scope — optionally one client (their total
   * spent) or one trip. Summed here in cents from the computed figures: the
   * database cannot `SUM` a balance that is itself a sum of another table.
   */
  /** Renders the Client Invoice PDF (#32). */
  async renderPdf(user: AuthenticatedUser, id: string) {
    const invoice = await this.findOne(user, id);
    const brand = await this.settings.documentBranding();
    const body = await renderInvoicePdf(invoice, brand);
    return {
      body,
      contentType: PDF_CONTENT_TYPE,
      filename: `Invoice-${invoice.number}.pdf`,
    };
  }

  async stats(user: AuthenticatedUser, query: ReceivableStatsInput) {
    const rows = await this.prisma.invoice.findMany({
      where: {
        deletedAt: null,
        ...this.scope(user),
        ...(query.clientId ? { clientId: query.clientId } : {}),
        ...(query.tripId ? { tripId: query.tripId } : {}),
      },
      select: FIGURES_SELECT,
    });
    return tally(rows);
  }

  // ---- For Reports (#23) --------------------------------------------------

  /**
   * Money received in `[from, to)` by the day it arrived: live payments on
   * live invoices the caller may see, with the FET inside them
   * (`collectedTally`). Cancelled invoices included — a payment that came in
   * is money that came in, whatever later happened to the bill.
   */
  async otherInvoiced(user: AuthenticatedUser, window: { from: Date; to: Date } | null) {
    const rows = await this.prisma.invoice.findMany({
      where: { AND: [this.scope(user), { tripId: null, deletedAt: null, status: InvoiceStatus.SENT,
        ...(window ? { issuedAt: { gte: window.from, lt: window.to } } : {}) }] },
      select: { amount: true },
    });
    return fromCents(rows.reduce((sum, row) => sum + toCents(row.amount), 0));
  }

  async collectedBetween(user: AuthenticatedUser, from: Date, to: Date) {
    const payments = await this.prisma.invoicePayment.findMany({
      where: {
        deletedAt: null,
        paidAt: { gte: from, lt: to },
        invoice: { deletedAt: null, ...this.scope(user) },
      },
      select: { amount: true, invoice: { select: { amount: true, fetAmount: true } } },
    });
    return collectedTally(payments);
  }

  // ---- For the Transactions ledger (#19) ---------------------------------

  /** Live payments on live invoices the caller may see, narrowed by the ledger's filter. */
  private movementWhere(user: AuthenticatedUser, filter: MovementFilter): Prisma.InvoicePaymentWhereInput {
    const term = filter.search?.trim();
    const reference = term ? referenceFromSearch(term) : null;
    const trip = term ? (/^TJ-?(\d{1,9})$/i.exec(term)?.[1] ?? null) : null;
    return {
      deletedAt: null,
      ...(dayRange(filter) ? { paidAt: dayRange(filter) } : {}),
      invoice: {
        deletedAt: null,
        ...this.scope(user),
        ...(filter.tripId ? { tripId: filter.tripId } : {}),
      },
      ...(term
        ? {
            OR: [
              ...(reference !== null ? [{ invoice: { reference } }] : []),
              ...(trip !== null ? [{ invoice: { trip: { reference: Number(trip) } } }] : []),
              { invoice: { client: searchAcross(term, ['firstName', 'lastName', 'companyName']) } },
              searchAcross(term, ['reference']),
            ],
          }
        : {}),
    };
  }

  /** The newest (or oldest) `take` payments received, as ledger rows, and how many match. */
  async movements(user: AuthenticatedUser, filter: MovementFilter, take: number): Promise<MovementSlice> {
    const where = this.movementWhere(user, filter);
    const [rows, total] = await Promise.all([
      this.prisma.invoicePayment.findMany({
        where,
        take,
        orderBy: [{ paidAt: filter.order }, { createdAt: filter.order }, { id: filter.order }],
        select: {
          id: true,
          amount: true,
          paidAt: true,
          method: true,
          reference: true,
          createdAt: true,
          invoice: {
            select: {
              id: true,
              reference: true,
              createdAt: true,
              client: CLIENT_SELECT,
              trip: { select: { id: true, reference: true, assignedBroker: ACTOR_SELECT } },
            },
          },
        },
      }),
      this.prisma.invoicePayment.count({ where }),
    ]);
    return {
      total,
      rows: rows.map(
        (row): Movement => ({
          id: `${MovementKind.CLIENT_PAYMENT}:${row.id}`,
          kind: MovementKind.CLIENT_PAYMENT,
          direction: MovementDirection.IN,
          date: row.paidAt,
          amount: money(row.amount),
          method: row.method,
          reference: row.reference,
          document: { id: row.invoice.id, number: invoiceNumber(row.invoice.reference, row.invoice.createdAt) },
          counterparty: {
            type: 'CLIENT',
            id: row.invoice.client.id,
            name:
              `${row.invoice.client.firstName} ${row.invoice.client.lastName}`.trim() ||
              row.invoice.client.companyName ||
              '—',
          },
          trip: row.invoice.trip ? { id: row.invoice.trip.id, reference: row.invoice.trip.reference } : null,
          broker: row.invoice.trip?.assignedBroker ?? null,
          createdAt: row.createdAt,
        }),
      ),
    };
  }

  /** Every payment received under the filter, counted and summed in cents. */
  async movementTotals(user: AuthenticatedUser, filter: MovementFilter): Promise<MovementTotals> {
    const rows = await this.prisma.invoicePayment.findMany({
      where: this.movementWhere(user, filter),
      select: { amount: true },
    });
    return { count: rows.length, cents: paidCents(rows), unvalued: 0 };
  }

  // ---- Link checks --------------------------------------------------------

  private async assertClient(user: AuthenticatedUser, id: string): Promise<void> {
    const client = await this.prisma.client.findFirst({ where: { id, ...this.clients.visibleWhere(user) }, select: { deletedAt: true } });
    if (!client) throw new BadRequestException('That client does not exist');
    if (client.deletedAt) throw new BadRequestException('That client has been archived. Restore them, or choose another.');
  }

  /** A live invoice in the caller's scope, with what its figures come from. */
  private async findLive(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.invoice.findFirst({
      where: { id, deletedAt: null, ...this.scope(user) },
      select: { ...FIGURES_SELECT, reference: true, createdAt: true, clientId: true, issuedAt: true, tripId: true, description: true, fetRate: true },
    });
    if (!row) throw new NotFoundException('Invoice not found');
    return row;
  }

  // ---- Invoice writes -----------------------------------------------------

  /**
   * Active invoice totals (draft and sent), shared by the ceiling and the
   * uninvoiced balance. Callers pass only trips already resolved in the
   * caller's trip scope, so every invoice on those trips counts — filtering
   * them again by the receivables scope could hide another person's invoice
   * on the same trip and let the ceiling be passed.
   */
  async invoicedCentsByTrip(tripIds: string[], excludeId?: string): Promise<Map<string, number>> {
    if (tripIds.length === 0) return new Map();
    const rows = await this.prisma.invoice.findMany({
      where: {
        tripId: { in: tripIds },
        deletedAt: null,
        status: { not: InvoiceStatus.CANCELLED },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { tripId: true, amount: true, fetAmount: true },
    });
    const totals = new Map<string, number>();
    for (const invoice of rows) {
      if (invoice.tripId) totals.set(invoice.tripId, (totals.get(invoice.tripId) ?? 0) + totalCents(invoice));
    }
    return totals;
  }

  /** Whatever the report window: booked trip value still to invoice, in the caller's scope. */
  async uninvoiced(user: AuthenticatedUser): Promise<number> {
    const trips = await this.trips.billingRows(user);
    const invoiced = await this.invoicedCentsByTrip(trips.map((trip) => trip.id));
    return fromCents(uninvoicedCents(trips, invoiced));
  }

  async create(user: AuthenticatedUser, dto: CreateInvoiceInput) {
    const trip = dto.tripId ? await this.trips.billingTarget(user, dto.tripId) : null;
    if (trip && dto.chargeFet !== undefined) throw new BadRequestException({ chargeFet: 'chargeFet is only for an invoice without a trip' });
    if (!trip && !dto.clientId) throw new BadRequestException({ clientId: 'Choose the client' });
    if (!trip && !dto.description) throw new BadRequestException({ description: 'Describe what this invoice is for' });
    if (!trip && dto.fetAmount !== undefined) throw new BadRequestException({ fetAmount: 'FET is computed by the server for an invoice without a trip' });
    const tax = trip ? { fetAmount: dto.fetAmount ?? 0, fetRate: null } : standaloneTax(dto.amount,
      dto.chargeFet ? (await this.settings.read()).defaultFetPercent / 100 : null);
    if (dto.clientId && dto.clientId !== trip?.clientId) await this.assertClient(user, dto.clientId);

    if (trip && trip.amountDue !== null) {
      const invoiced = await this.invoicedCentsByTrip([trip.id]);
      const alreadyInvoicedCents = invoiced.get(trip.id) ?? 0;
      const newInvoiceCents = totalCents({
        amount: dto.amount,
        fetAmount: dto.fetAmount ?? 0,
      });
      const tripTotalCents = toCents(trip.amountDue);

      if (alreadyInvoicedCents + newInvoiceCents > tripTotalCents) {
        const remainingCents = Math.max(0, tripTotalCents - alreadyInvoicedCents);
        const attempted = fromCents(alreadyInvoicedCents + newInvoiceCents);
        const tripTotal = fromCents(tripTotalCents);
        const remaining = fromCents(remainingCents);
        throw new BadRequestException({
          amount: `Total invoiced for trip TJ-${trip.reference} would reach ${attempted.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}, exceeding the amount due after ${Number(trip.creditApplied ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} of credit of ${tripTotal.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}. Maximum remaining amount to invoice is ${remaining.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}.`,
        });
      }
    }

    const created = await this.prisma.invoice.create({
      data: {
        tripId: trip?.id ?? null,
        clientId: dto.clientId ?? trip!.clientId,
        description: dto.description ?? null,
        fetRate: tax.fetRate === null ? null : Number(tax.fetRate),
        amount: dto.amount,
        fetAmount: tax.fetAmount,
        status: dto.status,
        issuedAt: dto.status === InvoiceStatus.SENT ? (dto.issuedAt ?? todayUtc()) : null,
        dueDate: dto.dueDate ?? null,
        notes: dto.notes ?? null,
        wireInstructions: dto.wireInstructions ?? null,
        createdById: user.id,
        updatedById: user.id,
      },
      select: { id: true, reference: true, createdAt: true },
    });

    await this.audit.record({
      actorId: user.id,
      action: 'invoice.created',
      entityType: 'Invoice',
      entityId: created.id,
      metadata: {
        number: invoiceNumber(created.reference, created.createdAt),
        tripReference: trip?.reference ?? null,
        status: dto.status,
      },
    });

    return this.findOne(user, created.id);
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateInvoiceInput) {
    const current = await this.findLive(user, id);
    const paid = paidCents(current.payments);
    if (dto.tripId !== undefined && dto.tripId !== current.tripId) throw new BadRequestException({ tripId: 'An invoice cannot change its trip or kind; cancel and re-raise it' });
    if (current.tripId && dto.chargeFet !== undefined) throw new BadRequestException({ chargeFet: 'chargeFet is only for an invoice without a trip' });
    if (!current.tripId && dto.fetAmount !== undefined) throw new BadRequestException({ fetAmount: 'FET is computed by the server for an invoice without a trip' });
    const tax = current.tripId ? { fetAmount: dto.fetAmount ?? current.fetAmount, fetRate: null } :
      standaloneTax(dto.amount ?? current.amount, dto.chargeFet === false ? null :
        dto.chargeFet === true && current.fetRate === null ? (await this.settings.read()).defaultFetPercent / 100 : current.fetRate);


    if (dto.clientId !== undefined && dto.clientId !== current.clientId) await this.assertClient(user, dto.clientId);

    // The total may move, but never below what has already come in — that
    // would leave the client owing a negative amount.
    const total = totalCents({
      amount: dto.amount ?? current.amount,
      fetAmount: tax.fetAmount,
    });
    if (total < paid) {
      throw new BadRequestException(
        `This invoice has ${fromCents(paid).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} paid against it; its total cannot go below that.`,
      );
    }

    // A draft or a cancelled invoice holds no money. Payments are withdrawn
    // first, so the ledger says where the money went.
    const status = dto.status ?? current.status;
    if (status !== InvoiceStatus.SENT && paid > 0) {
      throw new BadRequestException(
        status === InvoiceStatus.CANCELLED
          ? 'This invoice has payments recorded against it. Withdraw them before cancelling it.'
          : 'This invoice has payments recorded against it, so it cannot go back to draft.',
      );
    }

    // Over-invoicing guard: if active and linked to a trip, verify total does not exceed trip total
    if (status !== InvoiceStatus.CANCELLED && current.tripId) {
      const trip = await this.trips.billingTarget(user, current.tripId);
      if (trip && trip.amountDue !== null) {
        const invoiced = await this.invoicedCentsByTrip([current.tripId], id);
        const otherInvoicedCents = invoiced.get(current.tripId) ?? 0;
        const tripTotalCents = toCents(trip.amountDue);

        if (otherInvoicedCents + total > tripTotalCents) {
          const remainingCents = Math.max(0, tripTotalCents - otherInvoicedCents);
          const attempted = fromCents(otherInvoicedCents + total);
          const tripTotal = fromCents(tripTotalCents);
          const remaining = fromCents(remainingCents);
          throw new BadRequestException({
            amount: `Total invoiced for trip TJ-${trip.reference} would reach ${attempted.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}, exceeding the amount due after ${Number(trip.creditApplied ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} of credit of ${tripTotal.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}. Maximum remaining amount to invoice is ${remaining.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}.`,
          });
        }
      }
    }

    // Sent means a day it was sent; a draft has none. A cancelled invoice keeps
    // the day it went out — it was still sent.
    const issuedAt =
      status === InvoiceStatus.DRAFT
        ? null
        : dto.issuedAt !== undefined && dto.issuedAt !== null
          ? dto.issuedAt
          : (current.issuedAt ?? (status === InvoiceStatus.SENT ? todayUtc() : null));

    await this.prisma.invoice.update({
      where: { id },
      data: {
        ...(dto.clientId !== undefined ? { clientId: dto.clientId } : {}),
        ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
        fetAmount: tax.fetAmount,
        fetRate: tax.fetRate === null ? null : Number(tax.fetRate),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.dueDate !== undefined ? { dueDate: dto.dueDate } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.wireInstructions !== undefined ? { wireInstructions: dto.wireInstructions } : {}),
        issuedAt,
        updatedById: user.id,
      },
    });

    const statusChanged = dto.status !== undefined && dto.status !== current.status;
    await this.audit.record({
      actorId: user.id,
      action: statusChanged ? 'invoice.status_changed' : 'invoice.updated',
      entityType: 'Invoice',
      entityId: id,
      metadata: {
        number: invoiceNumber(current.reference, current.createdAt),
        fields: Object.keys(dto),
        ...(statusChanged ? { from: current.status, to: dto.status } : {}),
      },
    });

    return this.findOne(user, id);
  }

  /**
   * Archive. An invoice with money against it cannot be archived — the
   * payments would vanish from every total with it. Withdraw them first, or
   * leave the invoice where it is.
   */
  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    this.assertMayArchive(user, 'archive an invoice');
    const row = await this.findLive(user, id);
    if (row.payments.length > 0) {
      throw new BadRequestException('This invoice has payments recorded against it. Withdraw them before archiving it.');
    }
    await this.prisma.invoice.update({ where: { id }, data: { ...archiveData(user.id), updatedById: user.id } });
    await this.audit.record({
      actorId: user.id,
      action: 'invoice.archived',
      entityType: 'Invoice',
      entityId: id,
      metadata: { number: invoiceNumber(row.reference, row.createdAt) },
    });
  }

  async restore(user: AuthenticatedUser, id: string) {
    this.assertMayArchive(user, 'restore an invoice');
    const row = await this.prisma.invoice.findFirst({
      where: { id, deletedAt: { not: null } },
      select: { id: true, reference: true, createdAt: true },
    });
    if (!row) throw new NotFoundException('Archived invoice not found');
    await this.prisma.invoice.update({ where: { id }, data: { ...restoreData(user.id), updatedById: user.id } });
    await this.audit.record({
      actorId: user.id,
      action: 'invoice.restored',
      entityType: 'Invoice',
      entityId: id,
      metadata: { number: invoiceNumber(row.reference, row.createdAt) },
    });
    return this.findOne(user, id);
  }

  /** Invoices carrying live payments are skipped, and come back in `skipped`. */
  async removeMany(user: AuthenticatedUser, ids: string[]): Promise<BulkResult> {
    this.assertMayArchive(user, 'archive an invoice');
    const targets = await this.prisma.invoice.findMany({
      where: { id: { in: ids }, deletedAt: null, payments: { none: { deletedAt: null } } },
      select: { id: true, reference: true, createdAt: true },
    });
    if (targets.length) {
      await this.prisma.invoice.updateMany({
        where: { id: { in: targets.map((row) => row.id) } },
        data: { ...archiveData(user.id), updatedById: user.id },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'invoice.bulk_archived',
        entityType: 'Invoice',
        metadata: { count: targets.length, numbers: targets.map((row) => invoiceNumber(row.reference, row.createdAt)) },
      });
    }
    return bulkResult(ids, targets.map((row) => row.id));
  }

  async restoreMany(user: AuthenticatedUser, ids: string[]): Promise<BulkResult> {
    this.assertMayArchive(user, 'restore an invoice');
    const targets = await this.prisma.invoice.findMany({
      where: { id: { in: ids }, deletedAt: { not: null } },
      select: { id: true, reference: true, createdAt: true },
    });
    if (targets.length) {
      await this.prisma.invoice.updateMany({
        where: { id: { in: targets.map((row) => row.id) } },
        data: { ...restoreData(user.id), updatedById: user.id },
      });
      await this.audit.record({
        actorId: user.id,
        action: 'invoice.bulk_restored',
        entityType: 'Invoice',
        metadata: { count: targets.length, numbers: targets.map((row) => invoiceNumber(row.reference, row.createdAt)) },
      });
    }
    return bulkResult(ids, targets.map((row) => row.id));
  }

  // ---- Payments -----------------------------------------------------------

  /** A payment settles an invoice the client has been sent — and only that. */
  private assertTakesPayments(status: InvoiceStatus): void {
    if (status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('A cancelled invoice cannot take payments.');
    }
    if (status === InvoiceStatus.DRAFT) {
      throw new BadRequestException('Mark this invoice as sent before recording a payment against it.');
    }
  }

  private assertFits(total: number, otherPaid: number, amount: number): void {
    const problem = paymentProblem(total, otherPaid, amount);
    if (problem) throw new BadRequestException(problem);
  }

  private async findPayment(invoiceId: string, paymentId: string, archived: boolean) {
    const row = await this.prisma.invoicePayment.findFirst({
      where: { id: paymentId, invoiceId, deletedAt: archived ? { not: null } : null },
      select: { id: true, amount: true, method: true },
    });
    if (!row) throw new NotFoundException(archived ? 'Withdrawn payment not found' : 'Payment not found');
    return row;
  }

  async recordPayment(user: AuthenticatedUser, invoiceId: string, dto: CreatePaymentInput) {
    const invoice = await this.findLive(user, invoiceId);
    this.assertTakesPayments(invoice.status);
    this.assertFits(totalCents(invoice), paidCents(invoice.payments), toCents(dto.amount));

    const payment = await this.prisma.$transaction(async (tx) => {
      // Touching the invoice records who last moved its money.
      await tx.invoice.update({ where: { id: invoiceId }, data: { updatedById: user.id } });
      const payment = await tx.invoicePayment.create({
        data: {
          invoiceId,
          amount: dto.amount,
          paidAt: dto.paidAt ?? todayUtc(),
          method: dto.method,
          reference: dto.reference ?? null,
          notes: dto.notes ?? null,
          createdById: user.id,
          updatedById: user.id,
        },
      });
      await this.fet.forPayment(tx, payment, invoice);
      return payment;
    });

    await this.audit.record({
      actorId: user.id,
      action: 'invoice.payment_recorded',
      entityType: 'Invoice',
      entityId: invoiceId,
      metadata: {
        number: invoiceNumber(invoice.reference, invoice.createdAt),
        paymentId: payment.id,
        amount: dto.amount,
        method: dto.method,
      },
    });
    await this.audit.record({
      actorId: user.id,
      action: 'client.payment_recorded',
      entityType: 'Client',
      entityId: invoice.clientId,
      metadata: {
        number: invoiceNumber(invoice.reference, invoice.createdAt),
        amount: dto.amount,
        method: dto.method,
      },
    });

    return this.findOne(user, invoiceId);
  }

  async updatePayment(user: AuthenticatedUser, invoiceId: string, paymentId: string, dto: UpdatePaymentInput) {
    const invoice = await this.findLive(user, invoiceId);
    const payment = await this.findPayment(invoiceId, paymentId, false);

    if (dto.amount !== undefined) {
      // Measured against the invoice *without* this payment, or raising it by
      // a cent is checked against a total that still contains its old value.
      const others = paidCents(invoice.payments) - toCents(payment.amount);
      this.assertFits(totalCents(invoice), others, toCents(dto.amount));
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.invoice.update({ where: { id: invoiceId }, data: { updatedById: user.id } });
      const changed = await tx.invoicePayment.update({
        where: { id: paymentId },
        data: {
          ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
          ...(dto.paidAt !== undefined ? { paidAt: dto.paidAt } : {}),
          ...(dto.method !== undefined ? { method: dto.method } : {}),
          ...(dto.reference !== undefined ? { reference: dto.reference } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          updatedById: user.id,
        },
      });
      await this.fet.forPayment(tx, changed, invoice);
    });

    await this.audit.record({
      actorId: user.id,
      action: 'invoice.payment_updated',
      entityType: 'Invoice',
      entityId: invoiceId,
      metadata: {
        number: invoiceNumber(invoice.reference, invoice.createdAt),
        paymentId,
        fields: Object.keys(dto),
      },
    });

    return this.findOne(user, invoiceId);
  }

  /** Withdraw a payment entered by mistake. It stays on the record, withdrawn. */
  async withdrawPayment(user: AuthenticatedUser, invoiceId: string, paymentId: string) {
    this.assertMayArchive(user, 'withdraw a payment');
    const invoice = await this.findLive(user, invoiceId);
    const payment = await this.findPayment(invoiceId, paymentId, false);

    await this.prisma.$transaction(async (tx) => {
      await tx.invoice.update({ where: { id: invoiceId }, data: { updatedById: user.id } });
      const changed = await tx.invoicePayment.update({
        where: { id: paymentId },
        data: { ...archiveData(user.id), updatedById: user.id },
      });
      await this.fet.forPayment(tx, changed, invoice);
    });

    await this.audit.record({
      actorId: user.id,
      action: 'invoice.payment_withdrawn',
      entityType: 'Invoice',
      entityId: invoiceId,
      metadata: {
        number: invoiceNumber(invoice.reference, invoice.createdAt),
        paymentId,
        amount: money(payment.amount),
      },
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client.payment_withdrawn',
      entityType: 'Client',
      entityId: invoice.clientId,
      metadata: {
        number: invoiceNumber(invoice.reference, invoice.createdAt),
        amount: money(payment.amount),
        method: payment.method,
      },
    });

    return this.findOne(user, invoiceId);
  }

  /**
   * Bring a withdrawn payment back — re-checked against the invoice as it is
   * now. A $12,000 wire withdrawn in March and restored in June lands on
   * whatever the invoice holds by then; without the check, withdraw-and-
   * restore walks straight past the rule that an invoice is never overpaid.
   */
  async restorePayment(user: AuthenticatedUser, invoiceId: string, paymentId: string) {
    this.assertMayArchive(user, 'restore a payment');
    const invoice = await this.findLive(user, invoiceId);
    const payment = await this.findPayment(invoiceId, paymentId, true);
    this.assertTakesPayments(invoice.status);
    this.assertFits(totalCents(invoice), paidCents(invoice.payments), toCents(payment.amount));

    await this.prisma.$transaction(async (tx) => {
      await tx.invoice.update({ where: { id: invoiceId }, data: { updatedById: user.id } });
      const changed = await tx.invoicePayment.update({
        where: { id: paymentId },
        data: { ...restoreData(user.id), updatedById: user.id },
      });
      await this.fet.forPayment(tx, changed, invoice);
    });

    await this.audit.record({
      actorId: user.id,
      action: 'invoice.payment_restored',
      entityType: 'Invoice',
      entityId: invoiceId,
      metadata: {
        number: invoiceNumber(invoice.reference, invoice.createdAt),
        paymentId,
        amount: money(payment.amount),
      },
    });

    return this.findOne(user, invoiceId);
  }
  // ---- Marked sent by an email (Feedback B6) ---------------------------------

  /**
   * Moves a DRAFT invoice to SENT for an email that will be delivered, through
   * the ordinary update rule, and returns what it was before. An invoice that
   * is already SENT has nothing to mark: null. The caller has already checked
   * `RECEIVABLES · CREATE` (the action Mark Sent uses; there is no SEND).
   */
  async markForEmail(user: AuthenticatedUser, id: string): Promise<MarkedSent | null> {
    const before = await this.findOne(user, id);
    if (before.status !== InvoiceStatus.DRAFT) return null;
    const sent = await this.update(user, id, { status: InvoiceStatus.SENT });
    return {
      kind: 'INVOICE',
      id,
      label: before.number,
      before: { status: before.status, issuedAt: before.issuedAt?.toISOString() ?? null },
      after: { updatedAt: sent.updatedAt.toISOString() },
    };
  }

  /**
   * Back to DRAFT after its email finally failed — only while unchanged since
   * and with no payment recorded against it (a payment means the client has it).
   */
  async undoEmailSent(mark: MarkedSent, failure: SendFailure): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.invoice.updateMany({
        where: { id: mark.id, deletedAt: null, status: InvoiceStatus.SENT, payments: { none: {} }, updatedAt: new Date(mark.after.updatedAt) },
        data: { status: mark.before.status as InvoiceStatus, issuedAt: mark.before.issuedAt ? new Date(mark.before.issuedAt) : null, updatedById: null },
      });
      if (result.count) await tx.auditLog.create({ data: {
        actorId: null, action: 'invoice.send_undone', entityType: 'Invoice', entityId: mark.id,
        metadata: { ...failure },
      } });
      return result.count > 0;
    });
  }

}
