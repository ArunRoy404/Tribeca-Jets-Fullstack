import { FetService } from '../fet/fet.service.js';
import { isAccountant } from '../../common/authorization/roles.js';
import type { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import type { MarkedSent } from '../../common/email/marked-sent.js';
import { MailOutcomes } from '../../core/mail/mail.outcomes.js';
import { TripRequestsService } from '../trip-requests/trip-requests.service.js';
import { OperatorQuotesService } from '../operator-quotes/operator-quotes.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { MailService } from '../../core/mail/mail.service.js';
import {
  paginate,
  type AuthenticatedUser,
  type Paginated,
} from '../../common/types/api.types.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import {
  equalsAny,
  orderByField,
  searchAcross,
} from '../../common/database/filters.js';
import { isAdministrator } from '../../common/authorization/roles.js';
import { Action, Module, canDo } from '../../common/authorization/access.js';
import {
  EmailMessageStatus,
  NotificationKind,
} from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ClientsService } from '../clients/clients.service.js';
import { OperatorsService } from '../operators/operators.service.js';
import { TripsService } from '../trips/trips.service.js';
import { QuotesService } from '../quotes/quotes.service.js';
import { ReceivablesService } from '../receivables/receivables.service.js';
import { invoiceNumber } from '../receivables/receivables.amounts.js';
import { ItinerariesService } from '../itineraries/itineraries.service.js';
import { PDF_CONTENT_TYPE } from '../../common/pdf/pdf.document.js';
import type { MailAttachment } from '../../core/mail/mail.interface.js';
import { mergeField } from './email.fields.js';
import {
  airportCode,
  formatDay,
  formatMoney,
  formatRoute,
  formatTime,
  renderMerge,
  unknownTokens,
  type MergeValues,
} from './email.merge.js';
import type {
  PreviewEmailInput,
  QueryEmailsInput,
  SendEmailInput,
} from './dto/email.dto.js';

const ACTOR_SELECT = {
  select: { id: true, firstName: true, lastName: true, email: true },
} satisfies Prisma.UserDefaultArgs;

const EMAIL_LIST_SELECT = {
  id: true,
  toEmail: true,
  toName: true,
  subject: true,
  status: true,
  error: true,
  templateId: true,
  template: { select: { id: true, name: true, category: true } },
  clientId: true,
  client: {
    select: { id: true, firstName: true, lastName: true, companyName: true },
  },
  operatorId: true,
  operator: { select: { id: true, name: true } },
  tripId: true,
  trip: { select: { id: true, reference: true } },
  quoteId: true,
  quote: { select: { id: true, reference: true } },
  fetReportId: true,
  cc: true,
  itineraryId: true,
  tripRequestId: true,
  operatorQuoteId: true,
  invoiceId: true,
  invoice: { select: { id: true, reference: true, createdAt: true } },
  createdAt: true,
  createdById: true,
  createdBy: ACTOR_SELECT,
} satisfies Prisma.EmailMessageSelect;

const EMAIL_DETAIL_SELECT = {
  ...EMAIL_LIST_SELECT,
  body: true,
} satisfies Prisma.EmailMessageSelect;

type EmailRow = Prisma.EmailMessageGetPayload<{
  select: typeof EMAIL_LIST_SELECT;
}>;

/** The invoice as its printed number ("INV-2026-0042"), worked out here once rather than in the browser. */
function serialise<T extends EmailRow>({ invoice, ...row }: T) {
  return {
    ...row,
    invoice: invoice
      ? {
          id: invoice.id,
          number: invoiceNumber(invoice.reference, invoice.createdAt),
        }
      : null,
  };
}

interface Recipient {
  kind: 'client' | 'operator' | 'accountant';
  id: string;
  name: string;
  email: string | null;
}

interface Resolved {
  recipient: Recipient;
  values: MergeValues;
}

/**
 * Sending an email from the CRM (Email Templates, #21; scope §6.17), and the
 * log of every one sent.
 *
 * Every record an email names is read through the module that owns it, under
 * the caller's own scope and capability — so the preview can never fill in a
 * figure its sender could not have opened, and a broker cannot email a client
 * that is not theirs. Each must also belong to the recipient: a client is
 * never sent somebody else's invoice.
 *
 * **Delivery is the system's mail server**, the one that already sends
 * sign-in codes, with the sender's own address as Reply-To. The scope leaves
 * the exact Gmail workflow open (§17); this is the direct implementation
 * until it is decided, and a Gmail transport would replace the delivery here
 * without changing any screen.
 */
@Injectable()
export class EmailsService implements OnModuleInit, OnModuleDestroy {
  private unregister?: () => void;
  onModuleInit() {
    this.unregister = this.outcomes?.register(this);
  }
  onModuleDestroy() {
    this.unregister?.();
  }
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly clients: ClientsService,
    private readonly operators: OperatorsService,
    private readonly trips: TripsService,
    private readonly quotes: QuotesService,
    private readonly receivables: ReceivablesService,
    private readonly itineraries: ItinerariesService,
    private readonly requests: TripRequestsService,
    private readonly operatorQuotes: OperatorQuotesService,
    private readonly notifications: NotificationsService,
    private readonly outcomes: MailOutcomes,
    private readonly fet: FetService = undefined!,
  ) {}

  // ---- Scope ------------------------------------------------------------

  /** Emails I sent, or about a client or a trip I may see. ALL sees the lot. */
  private scopeWhere(user: AuthenticatedUser): Prisma.EmailMessageWhereInput {
    if (isAdministrator(user.role)) return {};
    return {
      OR: [
        { createdById: user.id },
        { client: { is: this.clients.visibleWhere(user) } },
        { trip: { is: this.trips.visibleWhere(user) } },
      ],
    };
  }

  /** "Sent" means a mail server accepted it — LOGGED and FAILED are not counted. */
  countSent(user: AuthenticatedUser, from: Date, to: Date): Promise<number> {
    return this.prisma.emailMessage.count({
      where: {
        AND: [
          this.scopeWhere(user),
          { status: EmailMessageStatus.SENT, createdAt: { gte: from, lt: to } },
        ],
      },
    });
  }

  // ---- Resolving what an email is about ----------------------------------

  /** A capability the email needs, beyond SEND: reading what it quotes. */
  private assertMayRead(
    user: AuthenticatedUser,
    module: Module,
    what: string,
  ): void {
    if (!canDo(user.access, module, Action.VIEW)) {
      throw new ForbiddenException(
        `Your role cannot read ${what}, so it cannot email about one.`,
      );
    }
  }

  /**
   * An owner module's 404 as a 400 naming the problem — the compose form
   * needs a reason — and an archived record refused, like any other write.
   */
  private async resolve<
    T extends { deletedAt?: Date | null; archived?: boolean },
  >(noun: string, read: () => Promise<T>): Promise<T> {
    let row: T;
    try {
      row = await read();
    } catch (error) {
      if (error instanceof NotFoundException)
        throw new BadRequestException(`That ${noun} does not exist`);
      throw error;
    }
    if (row.archived || row.deletedAt) {
      throw new BadRequestException(
        `That ${noun} has been archived. Restore it first.`,
      );
    }
    return row;
  }

  private notTheirs(noun: string, recipient: Recipient): never {
    throw new BadRequestException(`That ${noun} is not ${recipient.name}'s`);
  }

  private async context(
    user: AuthenticatedUser,
    input: PreviewEmailInput,
  ): Promise<Resolved> {
    const values: MergeValues = {};
    let recipient: Recipient;

    if (input.fetReportId) {
      this.assertFetSend(user, input);
      const report = await this.resolve('FET report', () =>
        this.fet.reportDetail(input.fetReportId!),
      );
      const defaults = await this.fet.reportDefaults();
      recipient = {
        kind: 'accountant',
        id: report.id,
        name: defaults.accountantName ?? 'Accountant',
        email: defaults.accountantEmail,
      };
      values.report_number = report.number;
      values.report_period = report.period;
      values.report_fet_total = formatMoney(report.fetTotal);
      values.report_entry_count = String(report.entryCount);
      values.accountant_name = defaults.accountantName;
    } else if (input.clientId) {
      this.assertMayRead(user, Module.CLIENTS, 'clients');
      const client = await this.resolve('client', () =>
        this.clients.emailRecipient(user, input.clientId!),
      );
      recipient = {
        kind: 'client',
        id: client.id,
        name: client.name,
        email: client.email,
      };
      values.client_name = client.name;
      values.client_first_name = client.firstName;
    } else {
      this.assertMayRead(user, Module.OPERATORS, 'operators');
      const operator = await this.resolve('operator', () =>
        this.operators.emailRecipient(input.operatorId!),
      );
      recipient = {
        kind: 'operator',
        id: operator.id,
        name: operator.name,
        email: operator.email,
      };
      values.operator_name = operator.name;
      values.operator_contact = operator.contact;
    }

    if (input.tripId) {
      this.assertMayRead(user, Module.TRIPS, 'trips');
      const trip = await this.resolve('trip', () =>
        this.trips.findOne(user, input.tripId!),
      );
      const owner =
        recipient.kind === 'client' ? trip.clientId : trip.operatorId;
      if (owner !== recipient.id) this.notTheirs('trip', recipient);
      if (recipient.kind === 'operator') {
        values.luggage_count =
          trip.luggageCount == null ? null : String(trip.luggageCount);
        values.luggage_weight_lb =
          trip.luggageWeightLb == null ? null : String(trip.luggageWeightLb);
      }
      const first = trip.legs[0];
      const last = trip.legs[trip.legs.length - 1];
      values.trip_id = `TJ-${trip.reference}`;
      values.route = formatRoute(trip.legs);
      values.origin = airportCode(first?.originAirport);
      values.destination = airportCode(last?.destinationAirport);
      values.departure_date = formatDay(
        first?.departureDate ?? trip.departureDate,
      );
      values.departure_time = formatTime(first?.departureTime);
      values.aircraft =
        trip.aircraft?.model ?? trip.aircraftDescription ?? null;
      values.tail_number = trip.aircraft?.tailNumber ?? null;
      values.passenger_count = trip.passengerCount
        ? String(trip.passengerCount)
        : null;
      if (!values.total_price && (trip as any).totalPrice != null)
        values.total_price = formatMoney((trip as any).totalPrice);
      if (!values.base_price && (trip as any).basePrice != null)
        values.base_price = formatMoney((trip as any).basePrice);
      if (!values.deposit_amount && (trip as any).depositAmount != null)
        values.deposit_amount = formatMoney((trip as any).depositAmount);
      if (!values.balance_due && (trip as any).clientBilling?.balance != null)
        values.balance_due = formatMoney((trip as any).clientBilling.balance);
    }

    if (input.tripRequestId || input.operatorQuoteId) {
      if (recipient.kind !== 'operator')
        throw new BadRequestException(
          'A trip request is emailed only to an operator',
        );
      this.assertMayRead(user, Module.OPERATOR_SOURCING, 'operator sourcing');
      if (!input.tripRequestId)
        throw new BadRequestException(
          'Choose the trip request for this operator ask',
        );
      const request = await this.resolve('trip request', () =>
        this.requests.findOne(user, input.tripRequestId!),
      );
      const ask = input.operatorQuoteId
        ? await this.resolve('operator quote', () =>
            this.operatorQuotes.findOne(user, input.operatorQuoteId!),
          )
        : null;
      if (
        ask &&
        (ask.tripRequestId !== request.id || ask.operatorId !== recipient.id)
      ) {
        throw new BadRequestException(
          'That operator quote is not this operator’s ask on this trip request',
        );
      }
      values.request_id = `TR-${request.reference}`;
      values.return_date = formatDay(request.returnDate);
      values.aircraft_category =
        request.aircraftPreference?.replaceAll('_', ' ') ?? null;
      values.suggested_aircraft = ask?.suggestedAircraft ?? null;
      values.luggage_count =
        request.luggageCount == null ? null : String(request.luggageCount);
      values.luggage_weight_lb =
        request.luggageWeightLb == null
          ? null
          : String(request.luggageWeightLb);
      if (!input.tripId) {
        const from = airportCode(request.originAirport);
        const to = airportCode(request.destinationAirport);
        values.route =
          from && to
            ? [from, to, ...(request.returnDate ? [from] : [])].join(' → ')
            : null;
        values.origin = from;
        values.destination = to;
        values.departure_date = formatDay(request.departureDate);
        values.departure_time =
          null; /* Requests store a departure day, not a time. Never invent one. */
        values.passenger_count =
          request.passengers == null ? null : String(request.passengers);
        values.aircraft = ask?.suggestedAircraft ?? values.aircraft_category;
      }
    }

    if (input.quoteId) {
      if (recipient.kind !== 'client')
        throw new BadRequestException(
          'A quote is sent to its client, not an operator',
        );
      this.assertMayRead(user, Module.QUOTES, 'quotes');
      const quote = await this.resolve('quote', () =>
        this.quotes.findOne(user, input.quoteId!),
      );
      if (quote.clientId !== recipient.id) this.notTheirs('quote', recipient);
      values.quote_id = `Q-${quote.reference}`;
      values.total_price = formatMoney(quote.totalPrice);
      values.base_price = formatMoney((quote as any).basePrice);
      values.deposit_amount = formatMoney((quote as any).depositAmount);
      values.balance_due = formatMoney(
        (quote as any).balanceDue ??
          (quote.totalPrice != null && (quote as any).depositAmount != null
            ? quote.totalPrice - (quote as any).depositAmount
            : null),
      );
      values.fet_amount = formatMoney(quote.fetAmount);
      values.quote_valid_until = formatDay(quote.validUntil);
      // The offer's own route, date and aircraft stand in only while no trip
      // is named — once one is, the booking is the fact.
      if (!input.tripId) {
        const from = airportCode(quote.originAirport);
        const to = airportCode(quote.destinationAirport);
        values.route =
          from && to
            ? [from, to, ...(quote.returnDate ? [from] : [])].join(' → ')
            : null;
        values.origin = from;
        values.destination = to;
        values.departure_date = formatDay(quote.departureDate);
        values.aircraft = quote.aircraft?.model ?? quote.quotedAircraft ?? null;
        values.passenger_count = quote.passengers
          ? String(quote.passengers)
          : null;
      }
    }

    if (input.invoiceId) {
      if (recipient.kind !== 'client')
        throw new BadRequestException(
          'An invoice is sent to its client, not an operator',
        );
      this.assertMayRead(user, Module.RECEIVABLES, 'invoices');
      const invoice = await this.resolve('invoice', () =>
        this.receivables.findOne(user, input.invoiceId!),
      );
      if (invoice.clientId !== recipient.id)
        this.notTheirs('invoice', recipient);
      values.invoice_id = invoice.number;
      values.invoice_total = formatMoney(invoice.total);
      values.amount_due = formatMoney(invoice.balance);
      values.due_date = formatDay(invoice.dueDate);
    }

    if (input.itineraryId) {
      if (recipient.kind !== 'client')
        throw new BadRequestException(
          'An itinerary is sent to its client, not an operator',
        );
      this.assertMayRead(user, Module.ITINERARIES, 'itineraries');
      const itinerary = await this.resolve('itinerary', () =>
        this.itineraries.findOne(user, input.itineraryId!),
      );
      if (itinerary.client?.id !== recipient.id)
        this.notTheirs('itinerary', recipient);
    }

    const sender = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { firstName: true, lastName: true, email: true },
    });
    values.broker_name = sender
      ? `${sender.firstName} ${sender.lastName}`.trim() || null
      : null;
    values.broker_email = sender?.email ?? user.email;

    return { recipient, values };
  }

  private async template(id: string | undefined) {
    if (!id) return null;
    const row = await this.prisma.emailTemplate.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        subject: true,
        body: true,
        active: true,
        deletedAt: true,
      },
    });
    if (!row || row.deletedAt)
      throw new BadRequestException('That template does not exist');
    if (!row.active)
      throw new BadRequestException(
        `"${row.name}" is switched off. Turn it on to use it.`,
      );
    return row;
  }

  /** Missing fields, with their labels, for the compose form to list. */
  private describeMissing(keys: string[]) {
    return keys.map((key) => ({
      key,
      label: mergeField(key)?.label ?? key,
      source: mergeField(key)?.source ?? null,
    }));
  }

  // ---- Preview and send --------------------------------------------------

  /**
   * The template filled in for this recipient — what the compose form opens
   * with. Nothing is sent and nothing is written. Fields that could not be
   * filled stay as their tokens and are listed, so the broker can pick the
   * record they need or type the fact in.
   */
  async preview(user: AuthenticatedUser, input: PreviewEmailInput) {
    if (input.fetReportId || isAccountant(user.role))
      this.assertFetSend(user, input);
    const { recipient, values } = await this.context(user, input);
    const template = await this.template(
      input.templateId ??
        (input.fetReportId
          ? (
              await this.prisma.emailTemplate.findFirst({
                where: { name: 'FET_REPORT', active: true, deletedAt: null },
                select: { id: true },
              })
            )?.id
          : undefined),
    );
    const defaults = input.fetReportId ? await this.fet.reportDefaults() : null;
    const subject = renderMerge(
      defaults?.fetReportSubject || template?.subject || '',
      values,
    );
    const body = renderMerge(
      defaults?.fetReportBody || template?.body || '',
      values,
    );
    return {
      to: {
        kind: recipient.kind,
        id: recipient.id,
        name: recipient.name,
        email: recipient.email,
      },
      cc: defaults?.accountantCc ?? [],
      templateId: template?.id ?? null,
      subject: subject.text,
      body: body.text,
      missing: this.describeMissing([
        ...new Set([...subject.missing, ...body.missing]),
      ]),
    };
  }

  async send(user: AuthenticatedUser, input: SendEmailInput) {
    this.assertFetSend(user, input);
    // A capability, so it is checked before any record is resolved.
    this.assertMayMark(user, input);
    const { recipient, values } = await this.context(user, input);
    const template = await this.template(input.templateId);
    const defaults = input.fetReportId ? await this.fet.reportDefaults() : null;
    if (input.fetReportId && input.toEmail) recipient.email = input.toEmail;
    const cc = input.fetReportId
      ? (input.cc ?? defaults?.accountantCc ?? [])
      : [];

    if (!recipient.email) {
      throw new BadRequestException(
        `${recipient.name} has no email address on file. Add one to their record first.`,
      );
    }
    const unknown = unknownTokens(input.subject, input.body);
    if (unknown.length) {
      throw new BadRequestException(
        `Unknown merge field: ${unknown.map((t) => `{${t}}`).join(', ')}`,
      );
    }
    const subject = renderMerge(input.subject, values);
    const body = renderMerge(input.body, values);
    const missing = [...new Set([...subject.missing, ...body.missing])];
    if (missing.length) {
      throw new BadRequestException(
        `Not on file for this email: ${this.describeMissing(missing)
          .map((m) => m.label)
          .join(', ')}. Pick the record it comes from, or type it in.`,
      );
    }

    // Written first as QUEUED, then handed to the mail queue, so the broker
    // gets an answer at once. The worker moves the row to SENT (a mail server
    // took it), LOGGED (none configured) or FAILED, and writes the timeline
    // entries then — `email.sent` means sent, not "about to be".
    const attachments = await this.buildAttachments(user, recipient, input);
    const toEmail = recipient.email;
    const storeEmail = (db: Pick<Prisma.TransactionClient, 'emailMessage'>) =>
      db.emailMessage.create({
        data: {
          fetReportId: input.fetReportId ?? null,
          cc,
          toEmail,
          toName: recipient.name,
          subject: subject.text,
          body: body.text,
          status: EmailMessageStatus.QUEUED,
          templateId: template?.id ?? null,
          clientId: recipient.kind === 'client' ? recipient.id : null,
          operatorId: recipient.kind === 'operator' ? recipient.id : null,
          tripId: input.tripId ?? null,
          quoteId: input.quoteId ?? null,
          invoiceId: input.invoiceId ?? null,
          itineraryId: input.itineraryId ?? null,
          tripRequestId: input.tripRequestId ?? null,
          operatorQuoteId: input.operatorQuoteId ?? null,
          createdById: user.id,
        },
        select: EMAIL_DETAIL_SELECT,
      });

    const row = input.fetReportId
      ? await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "fet_reports" WHERE "id" = ${input.fetReportId}::uuid FOR UPDATE`;
          const report = await tx.fetReport.findUnique({
            where: { id: input.fetReportId },
            select: { deletedAt: true },
          });
          if (!report || report.deletedAt)
            throw new BadRequestException(
              'That FET report is unavailable or archived',
            );
          return storeEmail(tx);
        })
      : await storeEmail(this.prisma);

    // Marking the document sent happens here, through its owner, and only for
    // an email that will be delivered. The receipt is stored before the job is
    // queued, so a failure the worker reports later can find it and undo it.
    // If the owner refuses the mark, nothing is queued: the email is not sent.
    if (input.markSent && this.mail.driverName === 'smtp') {
      try {
        const mark = await this.markDocument(user, input);
        if (mark)
          await this.prisma.emailMessage.update({
            where: { id: row.id },
            data: { markedSent: { ...mark } },
          });
      } catch (error) {
        const reason =
          error instanceof Error
            ? error.message
            : 'The document could not be marked sent';
        await this.prisma.emailMessage.update({
          where: { id: row.id },
          data: {
            status: EmailMessageStatus.FAILED,
            error: `Not sent: ${reason}`.slice(0, 1000),
          },
        });
        throw error;
      }
    }

    try {
      await this.mail.enqueue(
        {
          to: recipient.email,
          cc,
          subject: subject.text,
          text: body.text,
          replyTo: values.broker_email ?? undefined,
          attachments,
        },
        row.id,
      );
    } catch {
      await this.prisma.emailMessage.update({
        where: { id: row.id },
        data: {
          status: EmailMessageStatus.FAILED,
          error: 'The email could not be queued for sending',
        },
      });
      await this.outcomes.failed(row.id);
      throw new BadGatewayException(
        `The email to ${recipient.name} could not be queued, so nothing was sent. The attempt is in the sent log.`,
      );
    }

    // QUEUED alone cannot say whether it will reach anyone: without a mail
    // server the worker records it LOGGED. `willDeliver` tells the compose
    // form, which marks a quote or itinerary sent only when it is true.
    return { ...serialise(row), willDeliver: this.mail.driverName === 'smtp' };
  }

  /**
   * One document per email: the quote, else the invoice, else the itinerary.
   * An itinerary reached only through `tripId` is attached, never marked.
   */
  private markDocument(
    user: AuthenticatedUser,
    input: SendEmailInput,
  ): Promise<MarkedSent | null> {
    if (input.quoteId) return this.quotes.markForEmail(user, input.quoteId);
    if (input.invoiceId)
      return this.receivables.markForEmail(user, input.invoiceId);
    if (input.itineraryId)
      return this.itineraries.markForEmail(user, input.itineraryId);
    return Promise.resolve(null);
  }

  private assertFetSend(
    user: AuthenticatedUser,
    input: PreviewEmailInput,
  ): void {
    if (input.fetReportId) {
      if (!canDo(user.access, Module.FET, Action.SEND))
        throw new ForbiddenException(
          'You do not have permission for FET Accounting · Send',
        );
    } else if (
      isAccountant(user.role) ||
      !canDo(user.access, Module.EMAIL_TEMPLATES, Action.SEND)
    ) {
      throw new ForbiddenException('You do not have permission to send emails');
    }
  }

  private assertMayMark(user: AuthenticatedUser, input: SendEmailInput): void {
    if (!input.markSent) return;
    const permission = input.quoteId
      ? ([Module.QUOTES, Action.SEND] as const)
      : input.invoiceId
        ? ([Module.RECEIVABLES, Action.CREATE] as const)
        : input.itineraryId
          ? ([Module.ITINERARIES, Action.SEND] as const)
          : null;
    if (permission && !canDo(user.access, permission[0], permission[1])) {
      throw new ForbiddenException(
        'You do not have permission to mark this document sent',
      );
    }
  }

  /** Called after the worker has durably recorded final failure. */
  async onFailed(id: string): Promise<void> {
    const row = await this.prisma.emailMessage.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        markedSent: true,
        fetReportId: true,
        error: true,
        toName: true,
        subject: true,
        createdById: true,
        clientId: true,
        tripId: true,
      },
    });
    if (!row || row.status !== EmailMessageStatus.FAILED) return;
    const mark = row.markedSent as unknown as MarkedSent | null;
    const failure = {
      emailId: row.id,
      senderId: row.createdById,
      reason: row.error ?? 'The mail server did not accept the email',
    };
    let outcome = 'No document was marked sent by this email.';
    try {
      if (mark) {
        const owner =
          mark.kind === 'QUOTE'
            ? this.quotes
            : mark.kind === 'INVOICE'
              ? this.receivables
              : this.itineraries;
        const undone = await owner.undoEmailSent(mark, failure);
        const state =
          mark.kind === 'ITINERARY'
            ? mark.before.sentAt
              ? 'its previous sent state'
              : 'Not sent'
            : (mark.before.status
                ?.toLowerCase()
                .replace(/^./, (letter) => letter.toUpperCase()) ??
              'its previous state');
        outcome = undone
          ? `${mark.label} is back to ${state}.`
          : `${mark.label} was changed since, so it was left as it is.`;
        if (mark.kind === 'QUOTE')
          outcome += ' The enquiry and client stage were not rolled back.';
      }
    } catch {
      outcome =
        'Document recovery could not be completed. Check its current state before sending again.';
    } finally {
      // The sender is told in their bell and by email (Feedback B7). It was a
      // task in B6; a notice is what it always was meant to be.
      if (row.createdById) {
        await this.notifications.notify([row.createdById], {
          kind: NotificationKind.EMAIL_FAILED,
          title: `Email to ${row.toName} was not delivered`,
          body: outcome,
          link: row.fetReportId
            ? `/dashboard/fet-accounting?view=reports&report=${row.fetReportId}`
            : `/dashboard/email-templates?sent=true&email=${row.id}`,
          details: [
            { label: 'To', value: row.toName },
            { label: 'Subject', value: row.subject },
            { label: 'Reason', value: failure.reason },
          ],
          actorId: null,
        });
      }
    }
  }

  /**
   * When an email to a client is about a quote, an invoice or an itinerary,
   * attach the branded PDF document unless `attachPdf: false` was sent.
   */
  private async buildAttachments(
    user: AuthenticatedUser,
    recipient: Recipient,
    input: SendEmailInput,
  ): Promise<MailAttachment[] | undefined> {
    if (input.fetReportId) {
      const pdf = await this.fet.renderReportPdf(input.fetReportId);
      return [
        {
          filename: pdf.filename,
          contentType: PDF_CONTENT_TYPE,
          contentBase64: pdf.body.toString('base64'),
        },
      ];
    }
    if (input.attachPdf === false || recipient.kind !== 'client')
      return undefined;
    let pdf: { body: Buffer; filename: string } | null = null;
    if (input.quoteId) {
      pdf = await this.quotes.renderPdf(user, input.quoteId);
    } else if (input.invoiceId) {
      pdf = await this.receivables.renderPdf(user, input.invoiceId);
    } else if (input.itineraryId) {
      pdf = await this.itineraries.renderPdf(user, input.itineraryId);
    } else if (
      input.tripId &&
      canDo(user.access, Module.ITINERARIES, Action.VIEW)
    ) {
      pdf = await this.itineraries.renderPdfForTrip(user, input.tripId);
    }
    if (!pdf) return undefined;
    return [
      {
        filename: pdf.filename,
        contentType: PDF_CONTENT_TYPE,
        contentBase64: pdf.body.toString('base64'),
      },
    ];
  }

  // ---- The sent log -------------------------------------------------------

  async findAll(
    user: AuthenticatedUser,
    query: QueryEmailsInput,
  ): Promise<Paginated<unknown>> {
    const { skip, take } = toPrismaPagination(query);
    const where: Prisma.EmailMessageWhereInput = {
      AND: [
        this.scopeWhere(user),
        equalsAny(query, [
          'status',
          'fetReportId',
          'clientId',
          'operatorId',
          'tripId',
          'templateId',
        ]),
        searchAcross(query.search, ['subject', 'toName', 'toEmail']),
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.emailMessage.findMany({
        where,
        skip,
        take,
        orderBy: [orderByField(query.sortBy, query.sortOrder), { id: 'desc' }],
        select: EMAIL_LIST_SELECT,
      }),
      this.prisma.emailMessage.count({ where }),
    ]);
    return paginate(rows.map(serialise), total, query.page, query.limit);
  }

  async findOne(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.emailMessage.findFirst({
      where: { AND: [{ id }, this.scopeWhere(user)] },
      select: EMAIL_DETAIL_SELECT,
    });
    if (!row) throw new NotFoundException('Email not found');
    return serialise(row);
  }
}
