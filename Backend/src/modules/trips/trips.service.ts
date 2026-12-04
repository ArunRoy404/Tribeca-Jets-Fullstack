import { ClientsService } from '../clients/clients.service.js';
import { transferCommissions } from '../commissions/commissions.transfer.js';
import { TripCommissionMode, TripTransferStatus } from '../../generated/prisma/enums.js';
import type { DirectTransferInput, ApproveTransferInput, RequestTransferInput, QueryTransfersInput } from './dto/trip-transfer.dto.js';
import { defaultFetMode, resolveFetMode } from './trips.fet.js';
import { FBO_SELECT } from '../airports/fbo.select.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { uniquePastPassengers } from './trips.passengers.js';
import type { QueryClientPassengersInput } from '../clients/dto/client-passengers.dto.js';
import {
  assertBroker,
  BROKER_ROLES,
} from '../../common/authorization/roles.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Inject,
  forwardRef,
  NotFoundException,
  Optional,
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
  Reach,
} from '../../common/authorization/access.catalogue.js';
import {
  canDo,
  reachOf,
  resolveAccess,
} from '../../common/authorization/access.js';
import {
  ClientStatus,
  FlightStatus,
  InvoiceStatus,
  LeadStage,
  TaskPriority,
  TaskStatus,
  TaskSystemKind,
  TripApprovalStatus,
  TripStatus,
  TripType,
  UserRole,
  UserStatus,
  NotificationKind,
  LeadOrigin,
} from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { earnOnTripCompletion } from '../commissions/commissions.completion.js';
import { changeLeadOrigin, raiseForBooking } from '../commissions/commissions.booking.js';
import { commissionCentsByTrip } from '../commissions/commissions.values.js';
import { leadOriginFor } from '../commissions/commissions.rates.js';
import { netProfit } from '../commissions/commissions.amounts.js';
import { companyToday } from '../../common/dates/reminders.js';
import { TripExpensesService } from '../trip-expenses/trip-expenses.service.js';
import { ClientCreditsService } from '../client-credits/client-credits.service.js';
import type { TripCredits } from '../quotes/quotes.pricing.js';
import { tallyTrips, tripFigures, type TripPricingRow } from './trips.figures.js';
import {
  approveBlockedBy,
  confirmBlockedBy,
  createBlockedBy,
  initialApproval,
  rejectBlockedBy,
  resubmits,
} from './trips.approval.js';
import { fromCents, toCents } from '../../common/money/cents.js';
import { QuotesService } from '../quotes/quotes.service.js';
import { TripRequestsService } from '../trip-requests/trip-requests.service.js';
import { AirportsService } from '../airports/airports.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { fetDefaults } from '../../common/money/fet-defaults.js';
import { MailService } from '../../core/mail/mail.service.js';
import {
  TripPaymentState,
  todayUtc,
  tripPayment,
} from '../receivables/receivables.amounts.js';
import { tripOperatorPayment } from '../operator-payments/operator-payments.amounts.js';
import {
  ACTIVE_STATUSES,
  REVENUE_STATUSES,
  allowedNextStatuses,
  canMove,
  isEditable,
  legProblem,
} from './trips.lifecycle.js';
import type {
  BookQuoteInput,
  ChangeTripStatusInput,
  CreateTripInput,
  LegInput,
  PassengerInput,
  QueryTripsInput,
  RejectTripInput,
  TripWindow,
  UpdateTripInput,
} from './dto/trip.dto.js';

const TRANSFER_SELECT = {
  id: true, tripId: true, fromBrokerId: true, toBrokerId: true, status: true, note: true,
  decisionNote: true, commissionMode: true, clientReassigned: true, createdAt: true, createdById: true, decidedAt: true,
  fromBroker: { select: { id: true, firstName: true, lastName: true } },
  toBroker: { select: { id: true, firstName: true, lastName: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  trip: { select: { id: true, reference: true } },
} satisfies Prisma.TripTransferSelect;

/** A trip's price inputs — everything `priceQuote` reads, and nothing else. */
const PRICING_SELECT = {
  basePrice: true,
  fetEnabled: true,
  fetIncluded: true,
  fetRate: true,
  operatorCost: true,
  lineItems: true,
} as const;

const ACTOR_SELECT = {
  select: { id: true, firstName: true, lastName: true, email: true },
} satisfies Prisma.UserDefaultArgs;

const AIRPORT_SELECT = {
  // `defaultFbo` so the itinerary form's live preview shows the same FBO the
  // saved document will fall back to (#12), rather than a dash.
  select: {
    id: true,
    icao: true,
    iata: true,
    name: true,
    city: true,
    country: true,
    defaultFbo: { select: FBO_SELECT },
  },
} satisfies Prisma.AirportDefaultArgs;

/** The client as a row, so a rename shows everywhere the next time it is read. */
const CLIENT_SELECT = {
  select: {
    id: true,
    firstName: true,
    lastName: true,
    companyName: true,
    email: true,
    phone: true,
    type: true,
    status: true,
  },
} satisfies Prisma.ClientDefaultArgs;

const LEG_SELECT = {
  where: { deletedAt: null },
  orderBy: { sequence: 'asc' },
  select: {
    id: true,
    sequence: true,
    originAirportId: true,
    departureFboId: true,
    arrivalFboId: true,
    departureFbo: { select: FBO_SELECT },
    arrivalFbo: { select: FBO_SELECT },
    originAirport: AIRPORT_SELECT,
    destinationAirportId: true,
    destinationAirport: AIRPORT_SELECT,
    departureDate: true,
    departureTime: true,
  },
} satisfies Prisma.Trip$legsArgs;

const PASSENGER_SELECT = {
  where: { deletedAt: null },
  orderBy: { sequence: 'asc' },
  select: {
    id: true,
    sequence: true,
    fullName: true,
    dateOfBirth: true,
    passportNumber: true,
    weightLb: true,
  },
} satisfies Prisma.Trip$passengersArgs;

/**
 * The trip's live invoices, with exactly what its billing position is worked
 * out from (Receivables, #16). Read here as the trip's own relation and
 * summarised by the receivables module's pure arithmetic — the figures are
 * never returned raw, and never stored on the trip.
 */
const INVOICE_SELECT = {
  where: { deletedAt: null },
  select: {
    amount: true,
    fetAmount: true,
    status: true,
    dueDate: true,
    payments: { where: { deletedAt: null }, select: { amount: true } },
  },
} satisfies Prisma.Trip$invoicesArgs;

/** The trip's live operator bills, for its operator-payment position (#17). */
const PAYABLE_SELECT = {
  where: { deletedAt: null },
  select: {
    amount: true,
    status: true,
    dueDate: true,
    payments: { where: { deletedAt: null }, select: { amount: true } },
  },
} satisfies Prisma.Trip$operatorPayablesArgs;

/** Explicit select, never a bare row spread — see the users module for why. */
const TRIP_LIST_SELECT = {
  id: true,
  reference: true,
  leadOrigin: true,
  clientId: true,
  client: CLIENT_SELECT,
  assignedBrokerId: true,
  assignedBroker: ACTOR_SELECT,
  tripRequestId: true,
  quoteId: true,
  operatorId: true,
  operator: { select: { id: true, name: true } },
  aircraftId: true,
  aircraft: {
    select: {
      id: true,
      tailNumber: true,
      model: true,
      category: true,
      exteriorImageUrl: true,
      interiorImageUrl: true,
    },
  },
  aircraftDescription: true,
  type: true,
  status: true,
  operatorConfirmedAt: true,
  contractSentAt: true,
  contractReceivedAt: true,
  operatorPaymentReceivedAt: true,
  approvalStatus: true,
  approvedAt: true,
  approvedById: true,
  approvedBy: ACTOR_SELECT,
  rejectionReason: true,
  passengerCount: true,
  luggageCount: true,
  luggageWeightLb: true,
  departureDate: true,
  basePrice: true,
  fetEnabled: true,
  fetIncluded: true,
  fetRate: true,
  operatorCost: true,
  lineItems: true,
  legs: LEG_SELECT,
  invoices: INVOICE_SELECT,
  operatorPayables: PAYABLE_SELECT,
  createdAt: true,
  createdById: true,
  updatedAt: true,
  updatedById: true,
  ...ARCHIVE_SELECT,
  ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.TripSelect;

const TRIP_DETAIL_SELECT = {
  ...TRIP_LIST_SELECT,
  quote: {
    select: {
      id: true,
      reference: true,
      status: true,
      exteriorImageUrl: true,
      interiorImageUrl: true,
    },
  },
  tripRequest: { select: { id: true, reference: true, status: true } },
  passengers: PASSENGER_SELECT,
  internalNotes: true,
  clientNotes: true,
  createdBy: ACTOR_SELECT,
  updatedBy: ACTOR_SELECT,
  /**
   * Whether this trip's passenger document (Itineraries, #12) is built, and
   * whether it has been sent — enough for the confirmation checklist and the
   * flight-info card, without those cards making a second request.
   */
  itinerary: {
    select: {
      id: true,
      status: true,
      confirmedAt: true,
      sentAt: true,
      flightTime: true,
      arrivalTime: true,
    },
  },
} satisfies Prisma.TripSelect;

type ListRow = Prisma.TripGetPayload<{ select: typeof TRIP_LIST_SELECT }>;

/**
 * One leg as Schedule (#13) and Flight Tracking (#14) read it: the leg's own
 * day, time, airports and hand-set flight state, and its trip's facts read
 * through the relation — never copied. The itinerary rides along for the
 * outbound arrival time and flight time, the only place either is recorded.
 */
const LEG_VIEW_SELECT = {
  id: true,
  sequence: true,
  departureDate: true,
  departureTime: true,
  flightStatus: true,
  flightStatusAt: true,
  estimatedArrival: true,
  trackingUrl: true,
  updatedAt: true,
  deletedAt: true,
  originAirport: AIRPORT_SELECT,
  destinationAirport: AIRPORT_SELECT,
  trip: {
    select: {
      id: true,
      reference: true,
      status: true,
      type: true,
      deletedAt: true,
      fetEnabled: true,
  fetIncluded: true,
      fetRate: true,
      operatorConfirmedAt: true,
      client: CLIENT_SELECT,
      assignedBroker: ACTOR_SELECT,
      operator: { select: { id: true, name: true } },
      aircraft: {
        select: { id: true, tailNumber: true, model: true, category: true },
      },
      aircraftDescription: true,
      itinerary: {
        select: {
          id: true,
          status: true,
          arrivalTime: true,
          flightTime: true,
          deletedAt: true,
        },
      },
      invoices: INVOICE_SELECT,
      _count: { select: { legs: { where: { deletedAt: null } } } },
    },
  },
} satisfies Prisma.TripLegSelect;

export type LegViewRow = Prisma.TripLegGetPayload<{
  select: typeof LEG_VIEW_SELECT;
}> & { amountDue?: number | null };

/**
 * What narrows the calendar. Days are inclusive calendar days, compared
 * against the leg's own `departureDate`. With no `status`, a cancelled trip
 * is left off — a calendar of flights that are not happening is noise — and
 * asking for CANCELLED shows them.
 */
export interface ScheduleFilter {
  status?: TripStatus;
  type?: TripType;
  assignedBrokerId?: string;
  operatorId?: string;
  aircraftId?: string;
  search?: string;
}

/**
 * Which flights the tracking board lists. ACTIVE — the board's default — is
 * everything departing today or later, plus anything still reported in the
 * air or delayed whatever its day, so a flight that left last night is not
 * lost at midnight.
 */
export type FlightWindow = 'ACTIVE' | 'TODAY' | 'PAST';

export interface FlightFilter extends ScheduleFilter {
  window?: FlightWindow;
  /** A reported state, or NONE for flights nobody has reported on yet. */
  flightStatus?: FlightStatus | 'NONE';
  /** The desk's today, as a calendar day at midnight UTC. */
  today: Date;
}

export interface FlightUpdateInput {
  flightStatus?: FlightStatus;
  estimatedArrival?: string | null;
  trackingUrl?: string | null;
  note?: string;
}

/** Departure relative to today, on the first leg's day. */
function departureFilter(
  window: TripWindow | undefined,
): Prisma.TripWhereInput {
  if (!window) return {};
  const today = new Date();
  const start = new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  const tomorrow = new Date(start);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  switch (window) {
    case 'PAST':
      return { departureDate: { lt: start } };
    case 'TODAY':
      return { departureDate: { gte: start, lt: tomorrow } };
    case 'UPCOMING':
      return { departureDate: { gte: tomorrow } };
    case 'ONWARD':
      return { departureDate: { gte: start } };
    default:
      return {};
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
  value === null || value === undefined ? null : Number(value);

/**
 * Trips (#11) — the booked flight, and the module almost everything after it
 * reads from.
 *
 * Money follows the quotes module exactly: only what a person typed is stored,
 * and FET, total, profit and margin are computed on every read by the same
 * `priceQuote()`. A trip with no price yet has every computed figure null —
 * never zero. Operator cost, profit and margin are absent for a caller without
 * VIEW_FINANCIALS, as on a quote.
 */
@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(forwardRef(() => QuotesService))
    private readonly quotes: Pick<QuotesService, 'bookingSource'>,
    @Inject(forwardRef(() => TripRequestsService))
    private readonly requests: Pick<
      TripRequestsService,
      'assertTripTarget' | 'markConverted'
    >,
    private readonly airports: AirportsService,
    private readonly settings: SettingsService,
    _mail: MailService,
    // Optional only so unit specs that build the service by hand still compile.
    @Optional() private readonly notifications?: NotificationsService,
    // Typed as a Pick: Trips and Client Credits import each other, and a class
    // type here is evaluated at load time, before the other file exists (ESM).
    @Optional() @Inject(forwardRef(() => ClientCreditsService)) private readonly credits?: Pick<ClientCreditsService, 'appliedToTrips'>,
    @Optional() @Inject(forwardRef(() => TripExpensesService)) private readonly expenses?: Pick<TripExpensesService, 'includedByTrip' | 'excludedByTrip'>,
    @Optional() @Inject(forwardRef(() => ClientsService)) private readonly clients?: Pick<ClientsService, 'assignBroker'>,
  ) {}

  /** Every trip price read goes through this batched owner lookup. */
  async pricedRows<T extends TripPricingRow & { id: string }>(rows: T[], tx?: Prisma.TransactionClient, creditOverride?: ReadonlyMap<string,TripCredits>) {
    const ids = rows.map(row => row.id);
    const [credits, included, excluded] = await Promise.all([
      creditOverride ?? this.credits?.appliedToTrips(ids), this.expenses?.includedByTrip(ids,tx), this.expenses?.excludedByTrip(ids,tx),
    ]);
    return rows.map(row => ({ ...row, figures: tripFigures(row,credits?.get(row.id),{includedCents:included?.get(row.id) ?? 0,excludedCents:excluded?.get(row.id) ?? 0}) }));
  }

  /** Trusted internal reader; callers have already scoped their commission/trip rows. */
  async profitByTrip(ids: string[], tx: Prisma.TransactionClient = this.prisma) {
    const rows = ids.length ? await tx.trip.findMany({ where:{id:{in:[...new Set(ids)]}},select:{id:true,...PRICING_SELECT} }) : [];
    return new Map((await this.pricedRows(rows,tx)).map(row => [row.id,row.figures?.profit ?? null]));
  }

  /** Scope and lock picked trips before a financial write; completion uses this same trip lock. */
  async expenseTarget(user: AuthenticatedUser,id: string,tx: Prisma.TransactionClient = this.prisma,allowCancelled = false) {
    await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const row = await tx.trip.findFirst({where:{id,...this.visibleWhere(user)},select:{id:true,reference:true,status:true,deletedAt:true}});
    if (!row || row.deletedAt) throw new BadRequestException('That trip does not exist or has been archived');
    if (!allowCancelled && row.status === TripStatus.CANCELLED) throw new BadRequestException('This trip was cancelled');
    return row;
  }

  private async withLegAmounts(rows: LegViewRow[]): Promise<LegViewRow[]> {
    const credits = await this.credits?.appliedToTrips(rows.map((row) => row.trip.id));
    if (!credits?.size) return rows;
    const trips = await this.prisma.trip.findMany({ where: { id: { in: [...credits.keys()] } }, select: { id: true, ...PRICING_SELECT } });
    const due = new Map((await this.pricedRows(trips)).map(trip => [trip.id,trip.figures?.amountDue ?? null]));
    return rows.map((row) => ({ ...row, amountDue: due.get(row.trip.id) }));
  }

  async creditPricingTarget(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.trip.findFirst({ where: { id, ...this.visibilityScope(user) },
      select: { id: true, reference: true, deletedAt: true, ...PRICING_SELECT } });
    if (!row || row.deletedAt) throw new BadRequestException('That trip does not exist or has been archived');
    return row;
  }

  // ---- Scope ------------------------------------------------------------

  /**
   * Row-level visibility — the same rule as trip requests and quotes: a
   * broker sees the trips assigned to them and the unassigned ones, because
   * a booking that arrived before anyone owned it must not disappear.
   */
  private visibilityScope(user: AuthenticatedUser): Prisma.TripWhereInput {
    const reach = reachOf(user.access, Module.TRIPS);
    if (reach === Reach.ALL) return {};
    return { OR: [{ assignedBrokerId: user.id }, { assignedBrokerId: null }] };
  }

  private seesFinancials(user: AuthenticatedUser): boolean {
    return canDo(user.access, Module.TRIPS, Action.VIEW_MONEY);
  }

  /** Whether the caller may read what the trip's operators billed and were paid. */
  private seesOperatorPayments(user: AuthenticatedUser): boolean {
    return canDo(user.access, Module.OPERATOR_PAYMENTS, Action.VIEW);
  }

  /** Whether the caller may read what the client has been billed and paid. */
  private seesReceivables(user: AuthenticatedUser): boolean {
    return canDo(user.access, Module.RECEIVABLES, Action.VIEW);
  }

  /** Handing a trip to another broker needs `TRIPS · ASSIGN` — never the role. */
  private assertMayReassign(user: AuthenticatedUser): void {
    if (!canDo(user.access, Module.TRIPS, Action.ASSIGN)) {
      throw new ForbiddenException(
        'Reassigning a trip needs Trips · Reassign trips.',
      );
    }
  }

  /** Whether the caller signs off trips — `TRIPS · APPROVE`, never their role. */
  private mayApprove(user: AuthenticatedUser): boolean {
    return canDo(user.access, Module.TRIPS, Action.APPROVE);
  }

  private assertMayArchive(user: AuthenticatedUser): void {
    if (!canDo(user.access, Module.TRIPS, Action.ARCHIVE)) {
      throw new ForbiddenException(
        'Only an administrator can archive a trip. Cancel it instead.',
      );
    }
  }

  private async autoAdvanceClientOnBooking(
    tx: Prisma.TransactionClient,
    clientId: string,
    userId: string,
    tripReference: number,
  ): Promise<void> {
    const client = await tx.client.findUnique({
      where: { id: clientId },
      select: { status: true, leadStage: true },
    });
    if (!client) return;

    const nextStatus =
      client.status === ClientStatus.LEAD ? ClientStatus.ACTIVE : client.status;
    const nextStage = LeadStage.WON;

    if (nextStatus !== client.status || client.leadStage !== nextStage) {
      const changed = await tx.client.updateMany({
        where: {
          id: clientId,
          deletedAt: null,
          status: client.status,
          leadStage: client.leadStage,
        },
        data: {
          status: nextStatus,
          leadStage: nextStage,
          updatedById: userId,
        },
      });
      if (changed.count)
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'client.stage_changed',
            entityType: 'Client',
            entityId: clientId,
            metadata: {
              from: { status: client.status, leadStage: client.leadStage },
              to: { status: nextStatus, leadStage: nextStage },
              via: 'booking',
              tripReference,
            },
          },
        });
    }
  }

  // ---- Shaping ----------------------------------------------------------

  /**
   * The computed money, on every read. `null` across the board when no price
   * has been set — a draft trip with no price has no total, not a $0 one.
   */
  private serialise<T extends ListRow>(
    { invoices, operatorPayables, ...row }: T,
    user: AuthenticatedUser,
    priced: ReturnType<typeof tripFigures>,
  ) {
    const financials = this.seesFinancials(user);

    return {
      ...row,
      basePrice: priced?.basePrice ?? null,
      fetRate: Number(row.fetRate),
      fetAmount: priced?.fetAmount ?? null,
      extrasTotal: priced?.extrasTotal ?? null,
      totalPrice: priced?.totalPrice ?? null,
      amountDue: priced?.amountDue ?? null,
      taxableBase: priced?.taxableBase ?? null,
      creditApplied: priced?.creditApplied ?? null,
      creditBeforeFet: priced?.creditBeforeFet ?? null,
      creditAfterFet: priced?.creditAfterFet ?? null,
      lineItems: priced?.lineItems ?? [],
      ...(canDo(user.access,Module.EXPENSES,Action.VIEW) ? {expensesIncluded:priced?.expensesIncluded ?? null,expensesExcluded:priced?.expensesExcluded ?? null} : {}),
      ...(financials
        ? {
            operatorCost: toNumber(row.operatorCost),
            grossProfit: priced?.grossProfit ?? null,
            profit: priced?.profit ?? null,
            marginPercentage: priced?.marginPercentage ?? null,
            leadOrigin: row.leadOrigin,
          }
        : {
            operatorCost: undefined,
            grossProfit: undefined,
            profit: undefined,
            marginPercentage: undefined,
            leadOrigin: undefined,
          }),
      /**
       * The client's billing position across this trip's invoices (#16) —
       * absent for a role that may not read receivables, never a guess.
       */
      clientPayment: this.seesReceivables(user)
        ? {
            ...tripPayment(invoices, todayUtc(), priced?.amountDue),
            /**
             * What billing the whole trip would charge — the price and extras,
             * and the FET — so the invoice form's "bill the full trip" copies
             * server figures rather than adding them up in the browser. Null
             * while the trip has no price.
             */
            fullCharge: (() => {
              if (!priced) return null;
              const activeInvoices = invoices.filter(
                (inv) => inv.status !== InvoiceStatus.CANCELLED,
              );
              const invoicedBaseCents = activeInvoices.reduce(
                (sum, inv) => sum + toCents(inv.amount),
                0,
              );
              const invoicedFetCents = activeInvoices.reduce(
                (sum, inv) => sum + toCents(inv.fetAmount),
                0,
              );
              const remaining = Math.max(0, toCents(priced.amountDue) - invoicedBaseCents - invoicedFetCents);
              if (remaining === 0) return null;
              const tax = Math.min(remaining, Math.max(0, toCents(priced.fetAmount) - invoicedFetCents));
              return { amount: fromCents(remaining - tax), fetAmount: fromCents(tax) };
            })(),
          }
        : undefined,
      /**
       * What the trip's operators billed and have been paid (#17) — absent for
       * a role that may not read operator payments.
       */
      operatorPayment: this.seesOperatorPayments(user)
        ? tripOperatorPayment(operatorPayables)
        : undefined,
      operatorConfirmed: row.operatorConfirmedAt !== null,
      contractSent: row.contractSentAt !== null,
      contractSentAt: row.contractSentAt,
      contractReceived: row.contractReceivedAt !== null,
      contractReceivedAt: row.contractReceivedAt,
      contractStatus: row.contractReceivedAt
        ? 'RECEIVED'
        : row.contractSentAt
          ? 'SENT'
          : 'DRAFT',
      operatorPaymentReceived: row.operatorPaymentReceivedAt !== null,
      operatorPaymentReceivedAt: row.operatorPaymentReceivedAt,
      approvalStatus: row.approvalStatus,
      approvedAt: row.approvedAt,
      approvedBy: row.approvedBy,
      rejectionReason: row.rejectionReason,
      requiresApproval: row.approvalStatus === TripApprovalStatus.PENDING,
      nextStatuses: allowedNextStatuses(row.status),
      editable: isEditable(row.status) && row.deletedAt === null,
    };
  }

  // ---- Link checks ------------------------------------------------------

  /** The booking's lead origin, from its client's lead source (A1, B14a). Read on the server; never sent. */
  private async leadOriginOf(tx: Prisma.TransactionClient, clientId: string) {
    const client = await tx.client.findUnique({ where: { id: clientId }, select: { leadSource: true } });
    return leadOriginFor(client?.leadSource);
  }

  /**
   * Changes who generated the booking's lead (Commissions · Set rates &
   * overrides, with a reason). A pending, not-overridden automatic commission
   * is re-copied from the same rate row; anything else is left and the
   * answer says so. The history and audit rows are written with it.
   */
  async changeLeadOrigin(user: AuthenticatedUser, id: string, dto: { leadOrigin: LeadOrigin; reason: string }) {
    const today = companyToday(new Date(), (await this.settings.read()).companyTimeZone);
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const current = await this.findLive(user, id, tx);
      if (current.leadOrigin === dto.leadOrigin) {
        throw new BadRequestException(`This booking already has that lead origin.`);
      }
      return changeLeadOrigin(tx, {
        trip: { id, reference: current.reference, leadOrigin: current.leadOrigin, assignedBrokerId: current.assignedBrokerId },
        leadOrigin: dto.leadOrigin, reason: dto.reason, actorId: user.id, today,
      });
    });
  }

  private async assertClient(id: string): Promise<void> {
    const client = await this.prisma.client.findUnique({
      where: { id },
      select: { deletedAt: true },
    });
    if (!client) throw new BadRequestException('That client does not exist');
    if (client.deletedAt) {
      throw new BadRequestException(
        'That client has been archived. Restore them, or choose another.',
      );
    }
  }

  private async assertOperator(id: string | null | undefined): Promise<void> {
    if (!id) return;
    const row = await this.prisma.operator.findUnique({
      where: { id },
      select: { deletedAt: true },
    });
    if (!row) throw new BadRequestException('That operator does not exist');
    if (row.deletedAt)
      throw new BadRequestException(
        'That operator has been archived. Restore it, or choose another.',
      );
  }

  private async assertAircraft(id: string | null | undefined): Promise<void> {
    if (!id) return;
    const row = await this.prisma.aircraft.findUnique({
      where: { id },
      select: { deletedAt: true },
    });
    if (!row) throw new BadRequestException('That aircraft does not exist');
    if (row.deletedAt)
      throw new BadRequestException(
        'That aircraft has been archived. Restore it, or choose another.',
      );
  }

  private async assertTripRequest(
    user: AuthenticatedUser,
    id: string | null | undefined,
    clientId: string,
  ): Promise<void> {
    if (id) await this.requests.assertTripTarget(user, id, clientId);
  }

  /** Every airport the legs name must be a live row — verified via shared AirportsService.usable. */
  private async assertAirports(
    legs: LegInput[],
    previous?: Set<string>,
  ): Promise<void> {
    const ids = [
      ...new Set(
        legs.flatMap((leg) => [leg.originAirportId, leg.destinationAirportId]),
      ),
    ]
      // An airport already on this trip is not re-checked: archiving it later
      // must not lock the trip (AGENTS.md, "validate a foreign key only when it
      // is actually changing").
      .filter((id) => !previous?.has(id));
    for (const id of ids) {
      await this.airports.usable(id, 'airport');
    }
  }

  private assertLegs(type: TripType, legs: LegInput[]): void {
    const problem = legProblem(type, legs);
    if (problem) throw new BadRequestException(problem);
  }

  // ---- Notifications (Batch 4 - CRM Feedback 2.1 & 3.1 & 3.2) -----------

  private async notifyBrokerAssigned(
    actor: AuthenticatedUser,
    tripId: string,
    reference: number,
    brokerId: string,
    clientId: string,
    departureDate: Date | null,
  ): Promise<void> {
    try {
      const [client] = await Promise.all([
        this.prisma.client.findUnique({
          where: { id: clientId },
          select: { firstName: true, lastName: true, companyName: true },
        }),
        this.prisma.user.findUnique({
          where: { id: brokerId },
          select: { email: true, firstName: true, lastName: true },
        }),
      ]);
      const clientName = client
        ? `${client.firstName} ${client.lastName}`.trim() ||
          client.companyName ||
          'Client'
        : 'Client';

      await this.prisma.task.create({
        data: {
          title: `Review Assigned Trip TJ-${reference}`,
          systemKind: TaskSystemKind.TRIP_ASSIGNED,
          description: `You have been assigned as lead broker for trip TJ-${reference} (${clientName}).`,
          status: TaskStatus.TODO,
          priority: TaskPriority.HIGH,
          dueDate: todayUtc(),
          assigneeId: brokerId,
          clientId,
          tripId,
          createdById: actor.id,
          updatedById: actor.id,
        },
      });

      await this.notifications?.notify([brokerId], {
        kind: NotificationKind.TRIP_ASSIGNED,
        title: `Trip TJ-${reference} assigned`,
        body: `You have been assigned to manage TJ-${reference} (${clientName}).`,
        link: `/dashboard/trips/${tripId}`,
        actorId: actor.id,
        details: departureDate
          ? [
              {
                label: 'Departure date',
                value: departureDate.toISOString().slice(0, 10),
              },
            ]
          : [],
      });
    } catch {
      // Do not let notification dispatch fail the calling operation
    }
  }

  /**
   * Tells everyone who may approve the trip that it is waiting: a task on
   * their board and an email. "Who may approve" is whoever holds
   * `TRIPS · APPROVE` in their own set, read the way a session reads it.
   */
  private async notifyApprovers(
    actor: AuthenticatedUser,
    tripId: string,
    reference: number,
    clientId: string,
  ): Promise<string[]> {
    const emailed: string[] = [];
    try {
      const [client, submitter, staff] = await Promise.all([
        this.prisma.client.findUnique({
          where: { id: clientId },
          select: { firstName: true, lastName: true, companyName: true },
        }),
        this.prisma.user.findUnique({
          where: { id: actor.id },
          select: { firstName: true, lastName: true },
        }),
        this.prisma.user.findMany({
          where: {
            id: { not: actor.id },
            role: { not: UserRole.REFERRAL_AGENT },
            status: UserStatus.ACTIVE,
            deletedAt: null,
          },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            permissions: true,
          },
        }),
      ]);
      const approvers = this.holders(staff, Action.APPROVE);
      const clientName = client
        ? `${client.firstName} ${client.lastName}`.trim() ||
          client.companyName ||
          'Client'
        : 'Client';
      const brokerName = submitter
        ? `${submitter.firstName} ${submitter.lastName}`.trim() || 'Broker'
        : 'Broker';

      for (const approver of approvers) {
        await this.prisma.task.create({
          data: {
            title: `Approve Trip TJ-${reference}`,
            systemKind: TaskSystemKind.TRIP_APPROVAL,
            description: `Trip TJ-${reference} submitted by ${brokerName} (${clientName}) is waiting for approval.`,
            status: TaskStatus.TODO,
            priority: TaskPriority.HIGH,
            dueDate: todayUtc(),
            assigneeId: approver.id,
            clientId,
            tripId,
            createdById: actor.id,
            updatedById: actor.id,
          },
        });

        const result = await this.notifications?.notify([approver.id], {
          kind: NotificationKind.TRIP_APPROVAL_REQUESTED,
          title: `Trip TJ-${reference} needs approval`,
          body: `Submitted by ${brokerName} (${clientName}).`,
          link: `/dashboard/trips/${tripId}`,
          actorId: actor.id,
        });
        emailed.push(...(result?.emailed ?? []));
      }
    } catch {
      // Do not let notification dispatch fail the calling operation
    }
    return emailed;
  }

  /**
   * Every booking tells every active Admin and Super Admin, in the bell and by
   * email (Feedback B7, R2-T5) — except whoever booked it. Who is told is
   * "who someone is" (the stored role), as Ari asked; the approval task above
   * is separate, for those who may approve. Never fails the booking.
   */
  private async notifyBooked(
    actor: AuthenticatedUser,
    trip: { id: string; reference: number },
    clientId: string,
    status: TripStatus,
    approval: TripApprovalStatus,
    departureDate: Date | string | null | undefined,
    alreadyEmailed: string[] = [],
  ): Promise<void> {
    if (!this.notifications) return;
    try {
      const [recipients, client, booker] = await Promise.all([
        this.notifications.administrators(actor.id),
        this.prisma.client.findUnique({
          where: { id: clientId },
          select: { firstName: true, lastName: true, companyName: true },
        }),
        this.prisma.user.findUnique({
          where: { id: actor.id },
          select: { firstName: true, lastName: true },
        }),
      ]);
      if (!recipients.length) return;
      const clientName = client
        ? client.companyName || `${client.firstName} ${client.lastName}`.trim()
        : null;
      const bookerName = booker
        ? `${booker.firstName} ${booker.lastName}`.trim()
        : null;
      const day = departureDate
        ? new Date(departureDate).toISOString().slice(0, 10)
        : null;
      const pending = approval === TripApprovalStatus.PENDING;
      const reference = `TJ-${trip.reference}`;
      await this.notifications.notify(recipients, {
        kind: NotificationKind.TRIP_BOOKED,
        title: `${reference} booked${clientName ? ` for ${clientName}` : ''}`,
        body:
          [
            bookerName ? `Booked by ${bookerName}.` : null,
            pending ? 'Waiting for approval.' : null,
          ]
            .filter(Boolean)
            .join(' ') || null,
        link: `/dashboard/trips/${trip.id}`,
        details: [
          { label: 'Trip', value: reference },
          ...(clientName ? [{ label: 'Client', value: clientName }] : []),
          ...(bookerName ? [{ label: 'Booked by', value: bookerName }] : []),
          ...(day ? [{ label: 'Departure date', value: day }] : []),
          {
            label: 'Status',
            value: status
              .replaceAll('_', ' ')
              .toLowerCase()
              .replace(/^./, (c) => c.toUpperCase()),
          },
          ...(pending
            ? [{ label: 'Approval', value: 'Waiting for approval' }]
            : []),
        ],
        actorId: actor.id,
        noEmailFor: alreadyEmailed,
      });
    } catch {
      // Telling people about a booking must never fail the booking.
    }
  }

  // ---- Reads ------------------------------------------------------------

  async findAll(
    user: AuthenticatedUser,
    query: QueryTripsInput,
  ): Promise<Paginated<unknown>> {
    const { skip, take } = toPrismaPagination(query);
    const where: Prisma.TripWhereInput = {
      AND: [
        archiveFilter(query.archived),
        this.visibilityScope(user),
        equalsAny(query, [
          'status',
          'approvalStatus',
          'type',
          'clientId',
          'assignedBrokerId',
          'operatorId',
          'aircraftId',
        ]),
        departureFilter(query.departure),
        query.activeOnly ? { status: { in: [...ACTIVE_STATUSES] } } : {},
        query.search ? this.searchWhere(query.search) : {},
      ],
    };

    const [rows, total] = await Promise.all([
      this.prisma.trip.findMany({
        where,
        skip,
        take,
        // Nulls last whichever way it sorts: a draft with no date yet must not
        // sit at the top of an "upcoming departures" list.
        orderBy:
          query.sortBy === 'departureDate'
            ? [
                { departureDate: { sort: query.sortOrder, nulls: 'last' } },
                { reference: 'desc' },
              ]
            : orderByField(query.sortBy, query.sortOrder),
        select: TRIP_LIST_SELECT,
      }),
      this.prisma.trip.count({ where }),
    ]);

    const priced = new Map((await this.pricedRows(rows)).map(row => [row.id,row.figures]));
    return paginate(
      rows.map((row) => this.serialise(row, user, priced.get(row.id) ?? null)),
      total,
      query.page,
      query.limit,
    );
  }

  /** Search the reference ("TJ-1048" or "1048"), the client, the tail and the operator. */
  private searchWhere(term: string): Prisma.TripWhereInput {
    const digits = term.replace(/^TJ-?/i, '');
    const reference = /^\d{1,9}$/.test(digits) ? Number(digits) : null;
    return {
      OR: [
        ...(reference !== null ? [{ reference }] : []),
        {
          client: searchAcross(term, [
            'firstName',
            'lastName',
            'companyName',
            'email',
          ]),
        },
        { aircraft: searchAcross(term, ['tailNumber', 'model']) },
        { operator: searchAcross(term, ['name']) },
        searchAcross(term, ['aircraftDescription']),
      ],
    };
  }

  /** Archived trips included — the Archived tab links here. */
  async findOne(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.trip.findFirst({
      where: { id, ...this.visibilityScope(user) },
      select: TRIP_DETAIL_SELECT,
    });
    if (!row) throw new NotFoundException('Trip not found');
    const figures = (await this.pricedRows([row]))[0].figures;
    // B14a (A1): Tribeca's net profit — profit after included expenses, less
    // every live, non-cancelled commission. Money-side, like profit.
    const owed = this.seesFinancials(user)
      ? (await commissionCentsByTrip(this.prisma, new Map([[row.id, figures?.profit ?? null]]))).get(row.id) ?? null
      : undefined;
    return {
      ...this.serialise(row, user, figures),
      pendingTransfer: await this.prisma.tripTransfer.findFirst({ where: { tripId: id, status: TripTransferStatus.PENDING }, select: TRANSFER_SELECT }),
      ...(owed !== undefined
        ? { commissionsTotal: owed === null ? null : fromCents(owed), netProfit: netProfit(figures?.profit ?? null, owed) }
        : { commissionsTotal: undefined, netProfit: undefined }),
      // Passport numbers ride along only with the trip itself — whoever may
      // read the trip may read its manifest, and nobody else ever sees it.
    };
  }

  /**
   * The tiles above the board. Money is counted in the service because the
   * total is computed, not stored — `SUM(basePrice)` would be a figure that is
   * neither the offer nor the revenue (AGENTS.md).
   */
  async stats(user: AuthenticatedUser) {
    const scope = { deletedAt: null, ...this.visibilityScope(user) };
    const receivables = this.seesReceivables(user);
    const [byStatus, revenueRows, lateRows] = await Promise.all([
      this.prisma.trip.groupBy({
        by: ['status'],
        where: scope,
        _count: { _all: true },
      }),
      this.prisma.trip.findMany({
        where: {
          ...scope,
          status: { in: [...REVENUE_STATUSES] },
          basePrice: { not: null },
        },
        select: {
          id: true,
          basePrice: true,
          fetEnabled: true,
  fetIncluded: true,
          fetRate: true,
          operatorCost: true,
          lineItems: true,
        },
      }),
      // Only trips with a sent invoice past its due date can be late; the
      // payments decide whether they still are.
      receivables
        ? this.prisma.trip.findMany({
            where: {
              ...scope,
              invoices: {
                some: {
                  deletedAt: null,
                  status: InvoiceStatus.SENT,
                  dueDate: { lt: todayUtc() },
                },
              },
            },
            select: { invoices: INVOICE_SELECT },
          })
        : Promise.resolve([]),
    ]);

    const count = (status: TripStatus) =>
      byStatus.find((row) => row.status === status)?._count._all ?? 0;

    const tripTally = tallyTrips((await this.pricedRows(revenueRows)).map(row=>row.figures));
    const revenue = tripTally.revenue, profit = tripTally.profit, profitKnown = tripTally.profitTripCount;

    const financials = this.seesFinancials(user);
    return {
      active: ACTIVE_STATUSES.reduce((sum, status) => sum + count(status), 0),
      inFlight: count(TripStatus.IN_FLIGHT),
      confirmedOrBooked: count(TripStatus.CONFIRMED) + count(TripStatus.BOOKED),
      completed: count(TripStatus.COMPLETED),
      cancelled: count(TripStatus.CANCELLED),
      totalRevenue: financials ? Math.round(revenue * 100) / 100 : undefined,
      // Profit is summed only over trips whose operator cost is known, and
      // says how many that was — a profit total silently missing half the
      // trips reads as a bad month.
      totalProfit: financials ? Math.round(profit * 100) / 100 : undefined,
      profitTripCount: financials ? profitKnown : undefined,
      /**
       * Trips with an overdue client invoice (#16). Absent for a role that may
       * not read receivables.
       */
      paymentAttention: receivables
        ? lateRows.filter(
            (row) =>
              tripPayment(row.invoices).state === TripPaymentState.OVERDUE,
          ).length
        : undefined,
    };
  }

  /**
   * The dashboard's money for one window of departures (#24): booked and
   * flown trips whose first leg leaves in `[from, to)`, priced by the same
   * `priceQuote()` every read uses and summed in cents. A trip with no price
   * yet is counted as a trip but adds nothing, and `pricedCount` says how
   * many had one — a revenue figure silently missing half the week reads as
   * a bad week.
   *
   * Profit and margin are over the trips whose operator cost is known, and
   * absent for a role without VIEW_FINANCIALS, exactly as on the board.
   */
  async periodFigures(user: AuthenticatedUser, from: Date, to: Date) {
    const rows = await this.prisma.trip.findMany({
      where: {
        deletedAt: null,
        ...this.visibilityScope(user),
        status: { in: [...REVENUE_STATUSES] },
        departureDate: { gte: from, lt: to },
      },
      select: { id: true, ...PRICING_SELECT },
    });

    const tally = tallyTrips((await this.pricedRows(rows)).map((row) => row.figures));
    const financials = this.seesFinancials(user);
    return {
      tripCount: tally.tripCount,
      pricedCount: tally.pricedCount,
      revenue: tally.revenue,
      fet: tally.fet,
      profit: financials ? tally.profit : undefined,
      profitTripCount: financials ? tally.profitTripCount : undefined,
      /** Profit over the revenue of the same trips, to one decimal; null with nothing to divide. */
      marginPercentage: financials ? tally.marginPercentage : undefined,
    };
  }

  // ---- Reports (#23) ------------------------------------------------------

  /** Priced or unpriced revenue trips for the invoice owner, as of now, in trip scope. */
  async billingRows(user: AuthenticatedUser) {
    const rows = await this.prisma.trip.findMany({
      where: {
        deletedAt: null,
        ...this.visibilityScope(user),
        status: { in: [...REVENUE_STATUSES] },
      },
      select: { id: true, ...PRICING_SELECT },
    });
    return (await this.pricedRows(rows)).map((row) => ({
      id: row.id,
      amountDue: row.figures?.amountDue ?? null,
      totalPrice: row.figures?.totalPrice ?? null,
    }));
  }
  //
  // Reports stores nothing and prices nothing: it reads trips here, in the
  // trip scope, each with its own computed figures, and aggregates them.

  /**
   * Booked and flown trips — the revenue statuses — departing in
   * `[from, to)`, or every one when no window is given, each with the
   * facts a report groups by and its computed figures (null when unpriced).
   */
  private reportScope(user: AuthenticatedUser): Prisma.TripWhereInput {
    const reportsReach = reachOf(user.access, Module.REPORTS);
    const tripsReach = reachOf(user.access, Module.TRIPS);
    if (reportsReach === Reach.OWN || tripsReach === Reach.OWN) {
      return {
        OR: [{ assignedBrokerId: user.id }, { assignedBrokerId: null }],
      };
    }
    return {};
  }

  /**
   * Booked and flown trips for the Reports module (#23), with the figures
   * each trip's own arithmetic computes. Scoped by caller's REPORTS / TRIPS reach.
   * Oldest departure first, so an export reads as a ledger.
   */
  async reportRows(
    user: AuthenticatedUser,
    window: { from: Date; to: Date } | null,
  ) {
    const rows = await this.prisma.trip.findMany({
      where: {
        deletedAt: null,
        ...this.reportScope(user),
        status: { in: [...REVENUE_STATUSES] },
        ...(window
          ? { departureDate: { gte: window.from, lt: window.to } }
          : {}),
      },
      orderBy: [{ departureDate: 'asc' }, { reference: 'asc' }],
      select: {
        ...PRICING_SELECT,
        id: true,
        reference: true,
        status: true,
        departureDate: true,
        aircraftDescription: true,
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            companyName: true,
          },
        },
        assignedBroker: {
          select: { id: true, firstName: true, lastName: true },
        },
        operator: { select: { id: true, name: true } },
        aircraft: { select: { id: true, tailNumber: true, model: true } },
        legs: {
          orderBy: { sequence: 'asc' },
          take: 1,
          select: {
            originAirport: { select: { id: true, icao: true, iata: true } },
            destinationAirport: {
              select: { id: true, icao: true, iata: true },
            },
          },
        },
      },
    });

    const priced = new Map((await this.pricedRows(rows)).map(row => [row.id,row.figures]));
    // B14a: each trip's commissions, valued against the profit just priced
    // (the owner lookup), so Reports tallies net profit without a second sum.
    const owed = await commissionCentsByTrip(this.prisma, new Map(rows.map(row => [row.id, priced.get(row.id)?.profit ?? null])));
    return rows.map(
      // The raw price inputs stay out of the row; `figures` carries the result.
      ({
        basePrice: _basePrice,
        fetEnabled: _fetEnabled,
        fetIncluded: _fetIncluded,
        fetRate: _fetRate,
        operatorCost: _operatorCost,
        lineItems: _lineItems,
        legs,
        ...trip
      }) => ({
        ...trip,
        /** The first leg's origin and destination — a round trip reads as its outbound. */
        route: legs[0]
          ? {
              origin: legs[0].originAirport,
              destination: legs[0].destinationAirport,
            }
          : null,
        figures: priced.get(trip.id) ?? null,
        commissionsCents: owed.get(trip.id) ?? null,
      }),
    );
  }

  /** How many trips `reportRows(user, null)` would return — every operation on record. */
  async reportCount(user: AuthenticatedUser): Promise<number> {
    return this.prisma.trip.count({
      where: {
        deletedAt: null,
        ...this.reportScope(user),
        status: { in: [...REVENUE_STATUSES] },
      },
    });
  }

  /** Trips still ahead of the desk whose first leg leaves today or later. */
  async upcomingCount(user: AuthenticatedUser, today: Date): Promise<number> {
    return this.prisma.trip.count({
      where: {
        deletedAt: null,
        ...this.visibilityScope(user),
        status: { in: [...ACTIVE_STATUSES] },
        departureDate: { gte: today },
      },
    });
  }

  private holders<T extends { role: UserRole; permissions: Prisma.JsonValue | null }>(staff: T[], action: Action) {
    return staff.filter(person => canDo(resolveAccess(person.role, person.permissions), Module.TRIPS, action));
  }

  private async transferAudit(tx: Prisma.TransactionClient, actor: AuthenticatedUser, tripId: string, action: string, metadata: Prisma.InputJsonObject = {}) {
    await tx.auditLog.create({ data: { actorId: actor.id, entityType: 'Trip', entityId: tripId, action: `trip.${action}`, metadata } });
  }

  private async transferNotice(actor: AuthenticatedUser, recipient: string | null, tripId: string, title: string, body: string) {
    if (recipient && recipient !== actor.id) await this.notifications?.notify([recipient], {
      kind: NotificationKind.TRIP_TRANSFER_DECIDED, title, body, link: `/dashboard/trips/${tripId}`, actorId: actor.id,
    });
  }

  private async lockedTransferTrip(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string) {
    await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const trip = await tx.trip.findFirst({ where: { id, deletedAt: null, ...this.visibilityScope(user) },
      select: { id: true, reference: true, assignedBrokerId: true, clientId: true, status: true,
        createdAt: true, leadOrigin: true, departureDate: true } });
    if (!trip) throw new NotFoundException('Trip not found');
    if (trip.status === TripStatus.COMPLETED || trip.status === TripStatus.CANCELLED)
      throw new BadRequestException('A completed or cancelled trip cannot be transferred. Adjust settled money in Commissions.');
    return trip;
  }

  private async cancelTransfers(tx: Prisma.TransactionClient, user: AuthenticatedUser, tripId: string, decisionNote: string, exceptId?: string) {
    const pending = await tx.tripTransfer.findMany({ where: { tripId, status: TripTransferStatus.PENDING, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    for (const request of pending) {
      await tx.tripTransfer.update({ where: { id: request.id }, data: { status: TripTransferStatus.CANCELLED,
        decidedAt: new Date(), decidedById: user.id, decisionNote, updatedById: user.id } });
      await this.transferAudit(tx, user, tripId, 'transfer_cancelled', { requestId: request.id });
    }
    return pending.map(row => ({ ...row, decisionNote }));
  }

  /** The only writer of an existing trip's broker. All callers hold the trip lock. */
  async transfer(tx: Prisma.TransactionClient, actor: AuthenticatedUser, tripId: string,
    input: Omit<DirectTransferInput, 'toBrokerId'> & { toBrokerId: string | null }, requestId?: string, decisionNote?: string) {
    this.assertMayReassign(actor);
    const trip = await this.lockedTransferTrip(tx, actor, tripId);
    if (input.toBrokerId === trip.assignedBrokerId) {
      const broker = input.toBrokerId ? await tx.user.findUnique({ where: { id: input.toBrokerId }, select: { firstName: true, lastName: true } }) : null;
      throw new BadRequestException(`TJ-${trip.reference} is already with ${broker ? `${broker.firstName} ${broker.lastName}` : 'no broker'}`);
    }
    await assertBroker(tx, input.toBrokerId);
    if (input.reassignClient && !canDo(actor.access, Module.CLIENTS, Action.ASSIGN))
      throw new ForbiddenException('Reassigning the client needs Clients · Assign');
    if (input.commission.mode === TripCommissionMode.SPLIT) {
      if (!canDo(actor.access, Module.COMMISSIONS, Action.EDIT)) throw new ForbiddenException('Splitting commission needs Commissions · Set rates & overrides');
      const split = input.commission.split;
      if (!split || split.length < 2 || new Set(split.map(row => row.brokerId)).size !== split.length || split.reduce((sum, row) => sum + toCents(row.sharePercent), 0) !== 10000)
        throw new BadRequestException('Choose distinct brokers with shares summing to exactly 100%');
      for (const row of split) await assertBroker(tx, row.brokerId);
    }
    const person = await tx.user.findUnique({ where: { id: actor.id }, select: { firstName: true, lastName: true } });
    const actorName = person ? `${person.firstName} ${person.lastName}` : actor.email;
    const reason = decisionNote || input.note || `Transferred by ${actorName}`;
    const zone = (await this.settings.read()).companyTimeZone;
    const bookingDay = companyToday(trip.createdAt, zone);
    const mode = input.toBrokerId ? input.commission.mode : TripCommissionMode.KEEP;
    let warnings: string[] = [];
    if (input.toBrokerId) {
      if (!trip.assignedBrokerId) {
        const raised = await raiseForBooking(tx, { id: trip.id, reference: trip.reference, brokerId: input.toBrokerId, leadOrigin: trip.leadOrigin }, actor.id, bookingDay);
        if (!raised) warnings = await transferCommissions(tx, trip, input.toBrokerId, input.commission, actor.id, bookingDay, companyToday(new Date(), zone), reason);
        else if (mode === TripCommissionMode.SPLIT) warnings = await transferCommissions(tx, trip, input.toBrokerId, input.commission, actor.id, bookingDay, companyToday(new Date(), zone), reason);
      } else warnings = await transferCommissions(tx, trip, input.toBrokerId, input.commission, actor.id, bookingDay, companyToday(new Date(), zone), reason);
    }
    if (input.reassignClient) {
      if (!input.toBrokerId) throw new BadRequestException('Choose a receiving broker to reassign the client');
      if (!this.clients) throw new Error('Clients service unavailable');
      await this.clients.assignBroker(actor, trip.clientId, input.toBrokerId, tx);
    }
    const cancelled = await this.cancelTransfers(tx, actor, trip.id, `Closed: the trip was transferred by ${actorName}`, requestId);
    await tx.trip.update({ where: { id: trip.id }, data: { assignedBrokerId: input.toBrokerId, updatedById: actor.id } });
    const decision = { status: TripTransferStatus.APPROVED, decidedAt: new Date(), decidedById: actor.id,
      commissionMode: mode, clientReassigned: Boolean(input.reassignClient), updatedById: actor.id };
    const record = requestId
      ? await tx.tripTransfer.update({ where: { id: requestId }, data: { ...decision, decisionNote } })
      : await tx.tripTransfer.create({ data: { ...decision, tripId: trip.id, fromBrokerId: trip.assignedBrokerId,
        toBrokerId: input.toBrokerId, note: input.note, createdById: actor.id } });
    await this.transferAudit(tx, actor, trip.id, 'transferred', { from: trip.assignedBrokerId, to: input.toBrokerId, mode, requestId: requestId ?? null });
    if (requestId) await this.transferAudit(tx, actor, trip.id, 'transfer_approved', { requestId });
    return { trip, record, cancelled, warning: warnings.length ? warnings.join(' ') : undefined };
  }

  private async dispatchTransfer(actor: AuthenticatedUser, result: Awaited<ReturnType<TripsService['transfer']>>) {
    try {
      const { trip, record, cancelled } = result;
      if (record.toBrokerId && record.toBrokerId !== actor.id)
        await this.notifyBrokerAssigned(actor, trip.id, trip.reference, record.toBrokerId, trip.clientId, trip.departureDate);
      const receiver = record.toBrokerId ? await this.prisma.user.findUnique({ where: { id: record.toBrokerId }, select: { firstName: true, lastName: true } }) : null;
      const body = `TJ-${trip.reference} moved to ${receiver ? `${receiver.firstName} ${receiver.lastName}` : 'Unassigned'}`;
      await this.transferNotice(actor, trip.assignedBrokerId, trip.id, 'Trip transferred', body);
      for (const request of cancelled) await this.transferNotice(actor, request.createdById, trip.id, 'Transfer cancelled', request.decisionNote);
      if (record.createdById !== actor.id) await this.transferNotice(actor, record.createdById, trip.id, 'Transfer approved', `${body}${record.decisionNote ? ` — ${record.decisionNote}` : ''}`);
    } catch {
      // Notification lookup/dispatch cannot undo a committed transfer.
    }
  }

  async directTransfer(user: AuthenticatedUser, id: string, dto: DirectTransferInput) {
    const result = await this.prisma.$transaction(tx => this.transfer(tx, user, id, dto));
    await this.dispatchTransfer(user, result);
    return { transfer: result.record, warning: result.warning };
  }

  async requestTransfer(user: AuthenticatedUser, id: string, dto: RequestTransferInput) {
    if (canDo(user.access, Module.TRIPS, Action.ASSIGN)) throw new BadRequestException('You can transfer this trip yourself');
    if (!dto.note || dto.note.trim().length < 3) throw new BadRequestException('Give a note (3–500 characters)');
    let reference: number | undefined;
    let result;
    try {
      result = await this.prisma.$transaction(async tx => {
        const trip = await this.lockedTransferTrip(tx, user, id);
        reference = trip.reference;
        if (dto.toBrokerId === trip.assignedBrokerId) throw new BadRequestException(`TJ-${trip.reference} is already with that broker`);
        await assertBroker(tx, dto.toBrokerId);
        const row = await tx.tripTransfer.create({ data: { tripId: id, fromBrokerId: trip.assignedBrokerId,
          toBrokerId: dto.toBrokerId, note: dto.note, createdById: user.id, updatedById: user.id }, select: TRANSFER_SELECT });
        await this.transferAudit(tx, user, id, 'transfer_requested', { requestId: row.id, to: dto.toBrokerId });
        return row;
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
        throw new ConflictException(`A transfer of TJ-${reference} is already waiting for approval`);
      throw error;
    }
    try {
      const staff = await this.prisma.user.findMany({ where: { status: UserStatus.ACTIVE, deletedAt: null, id: { not: user.id } },
        select: { id: true, role: true, permissions: true } });
      await this.notifications?.notify(this.holders(staff, Action.ASSIGN).map(person => person.id), {
        kind: NotificationKind.TRIP_TRANSFER_REQUESTED, title: `Transfer of TJ-${reference} requested`, body: dto.note,
        link: `/dashboard/trips/${id}`, actorId: user.id,
      });
    } catch {
      // A notice must not fail the request that was already committed.
    }
    return result;
  }

  async listTransfers(user: AuthenticatedUser, query: QueryTransfersInput) {
    const { page, limit, ...filters } = query;
    const where = { ...filters, ...(!canDo(user.access, Module.TRIPS, Action.ASSIGN) ? { createdById: user.id } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.tripTransfer.findMany({ where, ...toPrismaPagination(query), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: TRANSFER_SELECT }),
      this.prisma.tripTransfer.count({ where }),
    ]);
    return paginate(rows, total, page, limit);
  }

  async decideTransfer(user: AuthenticatedUser, id: string, decision: 'approve' | 'decline' | 'withdraw', dto: ApproveTransferInput & { decisionNote?: string }) {
    if (decision !== 'withdraw') this.assertMayReassign(user);
    const initial = await this.prisma.tripTransfer.findFirst({ where: { id,
      ...(!canDo(user.access, Module.TRIPS, Action.ASSIGN) ? { createdById: user.id } : {}) } });
    if (!initial) throw new NotFoundException('Transfer request not found');
    if (decision === 'withdraw' && initial.createdById !== user.id) throw new ForbiddenException('Only the requester can withdraw this transfer');
    if (decision === 'decline' && (!dto.decisionNote || dto.decisionNote.trim().length < 3)) throw new BadRequestException('Give a decision note');
    const outcome = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${initial.tripId}::uuid FOR UPDATE`;
      const request = await tx.tripTransfer.findUniqueOrThrow({ where: { id } });
      if (request.status !== TripTransferStatus.PENDING) throw new ConflictException('This transfer is no longer pending');
      const trip = await tx.trip.findUniqueOrThrow({ where: { id: request.tripId }, select: { assignedBrokerId: true, reference: true, deletedAt: true } });
      if (decision === 'approve' && (trip.assignedBrokerId !== request.fromBrokerId || trip.deletedAt)) {
        const cancelled = await this.cancelTransfers(tx, user, request.tripId, `TJ-${trip.reference} has moved since this was requested`);
        return { moved: true as const, cancelled, reference: trip.reference };
      }
      if (decision === 'approve') {
        if (!request.toBrokerId) throw new BadRequestException('Choose a receiving broker');
        return { moved: false as const, result: await this.transfer(tx, user, request.tripId, {
          toBrokerId: request.toBrokerId, note: request.note ?? undefined,
          commission: dto.commission, reassignClient: dto.reassignClient,
        }, id, dto.decisionNote) };
      }
      const status = decision === 'decline' ? TripTransferStatus.DECLINED : TripTransferStatus.WITHDRAWN;
      const record = await tx.tripTransfer.update({ where: { id }, data: { status, decidedAt: new Date(), decidedById: user.id,
        decisionNote: dto.decisionNote, updatedById: user.id } });
      await this.transferAudit(tx, user, request.tripId, `transfer_${decision === 'decline' ? 'declined' : 'withdrawn'}`, { requestId: id });
      return { moved: false as const, record };
    });
    if (outcome.moved) {
      for (const request of outcome.cancelled) await this.transferNotice(user, request.createdById, request.tripId, 'Transfer cancelled', request.decisionNote);
      throw new ConflictException(`TJ-${outcome.reference} has moved since this was requested`);
    }
    if ('result' in outcome && outcome.result) {
      await this.dispatchTransfer(user, outcome.result);
      return { transfer: outcome.result.record, warning: outcome.result.warning };
    }
    if ('record' in outcome && outcome.record) {
      await this.transferNotice(user, outcome.record.createdById, outcome.record.tripId, `Transfer ${outcome.record.status.toLowerCase()}`, dto.decisionNote ?? 'Transfer withdrawn');
      return { transfer: outcome.record };
    }
  }

  // ---- Writes -----------------------------------------------------------

  private async fetLegs(legs: { originAirportId?: string | null; destinationAirportId?: string | null }[]) {
    return Promise.all(legs.map(async leg => ({
      originAirport: leg.originAirportId ? await this.airports.findOne(leg.originAirportId) : null,
      destinationAirport: leg.destinationAirportId ? await this.airports.findOne(leg.destinationAirportId) : null,
    })));
  }

  async create(user: AuthenticatedUser, dto: CreateTripInput) {
    if (dto.assignedBrokerId && dto.assignedBrokerId !== user.id)
      this.assertMayReassign(user);
    const mayApprove = this.mayApprove(user);
    const createBlock = createBlockedBy(dto.status, mayApprove);
    if (createBlock) throw new BadRequestException(createBlock);
    this.assertLegs(dto.type, dto.legs);
    await Promise.all([
      this.assertClient(dto.clientId),
      assertBroker(this.prisma, dto.assignedBrokerId),
      this.assertOperator(dto.operatorId),
      this.assertAircraft(dto.aircraftId),
      this.assertTripRequest(user, dto.tripRequestId, dto.clientId),
      this.assertAirports(dto.legs),
    ]);

    if (dto.status === TripStatus.CONFIRMED) {
      this.assertConfirmationReady({
        operatorId: dto.operatorId,
        operatorConfirmed: dto.operatorConfirmed,
        departureDate: dto.legs[0]?.departureDate,
        departureTime: dto.legs[0]?.departureTime,
        passengerCount: dto.passengerCount,
        passengers: dto.passengers,
      });
    }

    const assignedBrokerId =
      dto.assignedBrokerId === undefined
        ? BROKER_ROLES.includes(user.role)
          ? user.id
          : null
        : dto.assignedBrokerId;
    const settings = await this.settings.read();
    const mode = resolveFetMode(user, defaultFetMode(await this.fetLegs(dto.legs)), dto);
    const approval = initialApproval(mayApprove);

    const trip = await this.prisma.$transaction(async (tx) => {
      const leadOrigin = await this.leadOriginOf(tx, dto.clientId);
      const created = await tx.trip.create({
        data: {
          clientId: dto.clientId,
          // A broker's own booking is theirs unless they say otherwise.
          assignedBrokerId,
          leadOrigin,
          tripRequestId: dto.tripRequestId ?? null,
          operatorId: dto.operatorId ?? null,
          aircraftId: dto.aircraftId ?? null,
          aircraftDescription: dto.aircraftDescription ?? null,
          type: dto.type,
          status: dto.status,
          operatorConfirmedAt: dto.operatorConfirmed ? new Date() : null,
          contractSentAt: dto.contractSent ? new Date() : null,
          contractReceivedAt: dto.contractReceived ? new Date() : null,
          operatorPaymentReceivedAt: dto.operatorPaymentReceived
            ? new Date()
            : null,
          approvalStatus: approval,
          approvedAt:
            approval === TripApprovalStatus.APPROVED ? new Date() : null,
          approvedById:
            approval === TripApprovalStatus.APPROVED ? user.id : null,
          passengerCount: dto.passengerCount ?? null,
          luggageCount: dto.luggageCount ?? null,
          luggageWeightLb: dto.luggageWeightLb ?? null,
          departureDate: dto.legs[0]?.departureDate ?? null,
          basePrice: dto.basePrice ?? null,
          ...fetDefaults(dto, settings),
          fetEnabled: mode.fetEnabled, fetIncluded: mode.fetIncluded,
          operatorCost: dto.operatorCost ?? null,
          lineItems: (dto.lineItems ?? []) as Prisma.InputJsonValue,
          internalNotes: dto.internalNotes ?? null,
          clientNotes: dto.clientNotes ?? null,
          createdById: user.id,
          updatedById: user.id,
        },
        select: { id: true, reference: true, createdAt: true },
      });
      await this.writeLegs(tx, user, created.id, dto.legs, []);
      await this.writePassengers(tx, user, created.id, dto.passengers, []);
      await this.autoAdvanceClientOnBooking(
        tx,
        dto.clientId,
        user.id,
        created.reference,
      );
      await raiseForBooking(
        tx,
        { id: created.id, reference: created.reference, brokerId: assignedBrokerId, leadOrigin },
        user.id,
        companyToday(created.createdAt, settings.companyTimeZone),
      );
      return created;
    });

    if (dto.tripRequestId)
      await this.requests.markConverted(user, dto.tripRequestId);

    const approversEmailed =
      approval === TripApprovalStatus.PENDING
        ? await this.notifyApprovers(
            user,
            trip.id,
            trip.reference,
            dto.clientId,
          )
        : [];

    if (assignedBrokerId && assignedBrokerId !== user.id) {
      await this.notifyBrokerAssigned(
        user,
        trip.id,
        trip.reference,
        assignedBrokerId,
        dto.clientId,
        dto.legs[0]?.departureDate ? new Date(dto.legs[0].departureDate) : null,
      );
    }

    await this.notifyBooked(
      user,
      trip,
      dto.clientId,
      dto.status,
      approval,
      dto.legs[0]?.departureDate,
      approversEmailed,
    );

    await this.audit.record({
      actorId: user.id,
      action: 'trip.created',
      entityType: 'Trip',
      entityId: trip.id,
      metadata: {
        reference: trip.reference,
        status: dto.status,
        clientId: dto.clientId,
      },
    });

    return this.findOne(user, trip.id);
  }

  /**
   * Books an approved quote as a trip — the step the quote's status actions
   * have been pointing at since Quotes shipped.
   *
   * Copies the quote's client, broker, operator, aircraft, route, dates, party
   * and priced inputs as they stand at the moment of booking. A quote books
   * one trip: a second attempt is refused by name, pointing at the first.
   */
  async bookFromQuote(
    user: AuthenticatedUser,
    quoteId: string,
    dto: BookQuoteInput,
  ) {
    const mayApprove = this.mayApprove(user);
    const createBlock = createBlockedBy(dto.status, mayApprove);
    if (createBlock) throw new BadRequestException(createBlock);
    const quote = await this.quotes.bookingSource(user, quoteId);
    if (quote.trip) {
      throw new ConflictException(
        `This quote is already booked as TJ-${quote.trip.reference}.`,
      );
    }
    if (!quote.originAirportId || !quote.destinationAirportId) {
      throw new BadRequestException(
        'The quote has no route. Add its origin and destination before booking it.',
      );
    }

    if (dto.status === TripStatus.CONFIRMED) {
      // Quotes do not carry the operator tick or a leg time. Book first,
      // then fill those facts on the trip before confirming it.
      this.assertConfirmationReady({
        operatorId: quote.operatorId,
        operatorConfirmed: false,
        departureDate: quote.departureDate,
        departureTime: null,
        passengerCount: quote.passengers,
      });
    }

    const outbound = {
      originAirportId: quote.originAirportId,
      destinationAirportId: quote.destinationAirportId,
      departureDate: quote.departureDate,
      departureTime: null,
    };
    const legs: LegInput[] = quote.returnDate
      ? [
          outbound,
          {
            originAirportId: quote.destinationAirportId,
            destinationAirportId: quote.originAirportId,
            departureDate: quote.returnDate,
            departureTime: null,
          },
        ]
      : [outbound];

    const approval = initialApproval(mayApprove);
    const bookingTimeZone = (await this.settings.read()).companyTimeZone;

    const trip = await this.prisma.$transaction(async (tx) => {
      const leadOrigin = await this.leadOriginOf(tx, quote.clientId);
      const created = await tx.trip.create({
        data: {
          clientId: quote.clientId,
          assignedBrokerId: quote.assignedBrokerId,
          leadOrigin,
          tripRequestId: quote.tripRequestId,
          quoteId: quote.id,
          operatorId: quote.operatorId,
          aircraftId: quote.aircraftId,
          aircraftDescription: quote.quotedAircraft,
          type: quote.returnDate ? TripType.ROUND_TRIP : TripType.ONE_WAY,
          status: dto.status,
          approvalStatus: approval,
          approvedAt:
            approval === TripApprovalStatus.APPROVED ? new Date() : null,
          approvedById:
            approval === TripApprovalStatus.APPROVED ? user.id : null,
          passengerCount: quote.passengers,
          departureDate: quote.departureDate,
          basePrice: quote.basePrice,
          fetIncluded: quote.fetIncluded,
          fetEnabled: quote.fetEnabled,
          fetRate: quote.fetRate,
          operatorCost: quote.operatorCost,
          lineItems: quote.lineItems as Prisma.InputJsonValue,
          createdById: user.id,
          updatedById: user.id,
        },
        select: { id: true, reference: true, createdAt: true },
      });
      await this.writeLegs(tx, user, created.id, legs, []);
      await this.autoAdvanceClientOnBooking(
        tx,
        quote.clientId,
        user.id,
        created.reference,
      );
      await raiseForBooking(
        tx,
        { id: created.id, reference: created.reference, brokerId: quote.assignedBrokerId, leadOrigin },
        user.id,
        companyToday(created.createdAt, bookingTimeZone),
      );
      return created;
    });

    if (quote.tripRequestId)
      await this.requests.markConverted(user, quote.tripRequestId);

    const approversEmailed =
      approval === TripApprovalStatus.PENDING
        ? await this.notifyApprovers(
            user,
            trip.id,
            trip.reference,
            quote.clientId,
          )
        : [];

    if (quote.assignedBrokerId && quote.assignedBrokerId !== user.id) {
      await this.notifyBrokerAssigned(
        user,
        trip.id,
        trip.reference,
        quote.assignedBrokerId,
        quote.clientId,
        quote.departureDate ? new Date(quote.departureDate) : null,
      );
    }

    await this.notifyBooked(
      user,
      trip,
      quote.clientId,
      dto.status,
      approval,
      quote.departureDate,
      approversEmailed,
    );

    await this.audit.record({
      actorId: user.id,
      action: 'trip.booked_from_quote',
      entityType: 'Trip',
      entityId: trip.id,
      metadata: {
        reference: trip.reference,
        quoteId: quote.id,
        quoteReference: quote.reference,
      },
    });

    return this.findOne(user, trip.id);
  }

  /** A live trip within scope, for every write. */
  private async findLive(user: AuthenticatedUser, id: string, db: Prisma.TransactionClient = this.prisma) {
    const row = await db.trip.findFirst({
      where: { id, deletedAt: null, ...this.visibilityScope(user) },
      select: { fetEnabled: true, fetIncluded: true,
        id: true,
        reference: true,
        createdAt: true,
        leadOrigin: true,
        status: true,
        type: true,
        clientId: true,
        client: CLIENT_SELECT,
        assignedBrokerId: true,
        createdById: true,
        approvalStatus: true,
        tripRequestId: true,
        operatorId: true,
        aircraftId: true,
        operatorConfirmedAt: true,
        contractSentAt: true,
        contractReceivedAt: true,
        operatorPaymentReceivedAt: true,
        departureDate: true,
        passengerCount: true,
        legs: {
          where: { deletedAt: null },
          orderBy: { sequence: 'asc' },
          select: {
            id: true,
            originAirportId: true,
            destinationAirportId: true,
            departureDate: true,
            departureTime: true,
          },
        },
        passengers: { where: { deletedAt: null }, select: { id: true } },
      },
    });
    if (!row) throw new NotFoundException('Trip not found');
    return row;
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateTripInput) {
    const current = await this.findLive(user, id);
    if (!isEditable(current.status)) {
      throw new BadRequestException(
        `A ${current.status.toLowerCase()} trip is history. Move it back a step before editing it.`,
      );
    }

    // Only links that actually change are checked — see AGENTS.md.
    const clientId = dto.clientId ?? current.clientId;
    if (dto.clientId !== undefined && dto.clientId !== current.clientId)
      await this.assertClient(dto.clientId);
    if (
      dto.assignedBrokerId !== undefined &&
      dto.assignedBrokerId !== current.assignedBrokerId
    ) {
      this.assertMayReassign(user);
      await assertBroker(this.prisma, dto.assignedBrokerId);
    }
    if (dto.operatorId !== undefined && dto.operatorId !== current.operatorId)
      await this.assertOperator(dto.operatorId);
    if (dto.aircraftId !== undefined && dto.aircraftId !== current.aircraftId)
      await this.assertAircraft(dto.aircraftId);
    if (
      (dto.tripRequestId !== undefined &&
        dto.tripRequestId !== current.tripRequestId) ||
      (dto.clientId !== undefined &&
        dto.clientId !== current.clientId &&
        current.tripRequestId)
    ) {
      await this.assertTripRequest(
        user,
        dto.tripRequestId === undefined
          ? current.tripRequestId
          : dto.tripRequestId,
        clientId,
      );
    }

    const mode = resolveFetMode(user, defaultFetMode(await this.fetLegs(dto.legs ?? current.legs)), dto, { mode: current, defaults: defaultFetMode(await this.fetLegs(current.legs)) });
    const type = dto.type ?? current.type;
    if (dto.legs) {
      this.assertLegs(type, dto.legs);
      const previous = new Set(
        current.legs.flatMap((leg) => [
          leg.originAirportId,
          leg.destinationAirportId,
        ]),
      );
      await this.assertAirports(dto.legs, previous);
    } else if (dto.type && dto.type !== current.type) {
      // Changing the type without re-sending the legs must still leave a trip
      // whose legs fit it.
      this.assertLegs(type, current.legs);
    }

    // A declined trip edited by someone who cannot approve it goes back for
    // approval (client feedback 2.1) — the edit is the broker's answer.
    const resubmit = resubmits(
      current.approvalStatus,
      this.mayApprove(user),
      Object.keys(dto),
    );

    const {
      legs,
      passengers,
      operatorConfirmed,
      contractSent,
      contractReceived,
      operatorPaymentReceived,
      lineItems,
      assignedBrokerId,
      ...fields
    } = dto;
    const transferResult = await this.prisma.$transaction(async (tx) => {
      const moved = assignedBrokerId !== undefined && assignedBrokerId !== current.assignedBrokerId
        ? await this.transfer(tx, user, id, { toBrokerId: assignedBrokerId, commission: { mode: assignedBrokerId ? TripCommissionMode.FOLLOW : TripCommissionMode.KEEP } }) : null;
      await tx.trip.update({
        where: { id },
        data: {
          ...fields,
          fetEnabled: mode.fetEnabled, fetIncluded: mode.fetIncluded,
          ...(lineItems !== undefined
            ? { lineItems: lineItems as Prisma.InputJsonValue }
            : {}),
          ...(operatorConfirmed !== undefined
            ? {
                // Keep the original confirmation time when it is re-sent as true.
                operatorConfirmedAt: operatorConfirmed
                  ? (current.operatorConfirmedAt ?? new Date())
                  : null,
              }
            : {}),
          ...(contractSent !== undefined
            ? {
                contractSentAt: contractSent
                  ? (current.contractSentAt ?? new Date())
                  : null,
              }
            : {}),
          ...(contractReceived !== undefined
            ? {
                contractReceivedAt: contractReceived
                  ? (current.contractReceivedAt ?? new Date())
                  : null,
              }
            : {}),
          ...(operatorPaymentReceived !== undefined
            ? {
                operatorPaymentReceivedAt: operatorPaymentReceived
                  ? (current.operatorPaymentReceivedAt ?? new Date())
                  : null,
              }
            : {}),
          ...(legs ? { departureDate: legs[0]?.departureDate ?? null } : {}),
          ...(resubmit
            ? {
                approvalStatus: TripApprovalStatus.PENDING,
                rejectionReason: null,
              }
            : {}),
          updatedById: user.id,
        },
      });
      if (legs)
        await this.writeLegs(
          tx,
          user,
          id,
          legs,
          current.legs.map((leg) => leg.id),
        );
      if (passengers)
        await this.writePassengers(
          tx,
          user,
          id,
          passengers,
          current.passengers.map((p) => p.id),
        );
      return moved;
    });
    if (transferResult) await this.dispatchTransfer(user, transferResult);

    if (dto.tripRequestId && dto.tripRequestId !== current.tripRequestId) {
      await this.requests.markConverted(user, dto.tripRequestId);
    }

    await this.audit.record({
      actorId: user.id,
      action: 'trip.updated',
      entityType: 'Trip',
      entityId: id,
      metadata: { reference: current.reference, fields: Object.keys(dto) },
    });

    if (resubmit) {
      await this.audit.record({
        actorId: user.id,
        action: 'trip.resubmitted',
        entityType: 'Trip',
        entityId: id,
        metadata: { reference: current.reference },
      });
      // The "declined" task has been answered by this edit.
      await this.prisma.task.updateMany({
        where: {
          tripId: id,
          systemKind: TaskSystemKind.TRIP_DECLINED,
          status: TaskStatus.TODO,
          deletedAt: null,
        },
        data: {
          status: TaskStatus.COMPLETED,
          completedAt: new Date(),
          updatedById: user.id,
        },
      });
      await this.notifyApprovers(user, id, current.reference, clientId);
    }

    return { ...await this.findOne(user, id), ...(transferResult ? { warning: transferResult.warning } : {}), fetOverrideRetained: mode.fetOverrideRetained };
  }

  /**
   * Replaces the leg list: rows sent with an id are updated in place, new ones
   * created, and stored legs missing from the list archived — never deleted.
   */
  private async writeLegs(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUser,
    tripId: string,
    legs: LegInput[],
    existingIds: string[],
  ) {
    const keep = new Set(
      legs
        .map((leg) => leg.id)
        .filter((legId): legId is string => Boolean(legId)),
    );
    const unknown = [...keep].filter((legId) => !existingIds.includes(legId));
    if (unknown.length)
      throw new BadRequestException('A leg id does not belong to this trip');

    const removed = existingIds.filter((legId) => !keep.has(legId));
    if (removed.length) {
      await tx.tripLeg.updateMany({
        where: { id: { in: removed } },
        data: { ...archiveData(user.id), updatedById: user.id },
      });
    }

    for (const [index, leg] of legs.entries()) {
      const previous = leg.id
        ? await tx.tripLeg.findFirst({
            where: { id: leg.id, tripId, deletedAt: null },
            select: {
              originAirportId: true,
              destinationAirportId: true,
              departureFboId: true,
              arrivalFboId: true,
            },
          })
        : null;
      const fboFields: {
        departureFboId?: string | null;
        arrivalFboId?: string | null;
      } = {};
      for (const side of ['departure', 'arrival'] as const) {
        const key = side === 'departure' ? 'departureFboId' : 'arrivalFboId';
        const airportKey =
          side === 'departure' ? 'originAirportId' : 'destinationAirportId';
        const airportChanged =
          previous && previous[airportKey] !== leg[airportKey];
        if (leg[key] !== undefined) {
          if (leg[key] && (leg[key] !== previous?.[key] || airportChanged)) {
            const airport = await tx.airport.findFirst({
              where: { id: leg[airportKey] },
              select: { icao: true },
            });
            await this.airports.assertFbo(
              leg[key],
              leg[airportKey],
              `Leg ${index + 1}'s ${side} FBO (${airport?.icao ?? leg[airportKey]})`,
              tx,
            );
          }
          fboFields[key] = leg[key];
        } else if (airportChanged) fboFields[key] = null;
      }
      const data = {
        ...fboFields,
        sequence: index + 1,
        originAirportId: leg.originAirportId,
        destinationAirportId: leg.destinationAirportId,
        departureDate: leg.departureDate ?? null,
        departureTime: leg.departureTime ?? null,
        updatedById: user.id,
      };
      if (leg.id) {
        await tx.tripLeg.update({ where: { id: leg.id }, data });
      } else {
        await tx.tripLeg.create({
          data: { ...data, tripId, createdById: user.id },
        });
      }
    }
  }

  async updateLegsFromItinerary(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUser,
    tripId: string,
    edits: {
      id: string;
      originAirportId: string;
      destinationAirportId: string;
      departureFboId?: string | null;
      arrivalFboId?: string | null;
    }[],
    departureTime?: string | null,
  ) {
    if (!canDo(user.access, Module.TRIPS, Action.EDIT))
      throw new ForbiddenException(
        'Changing itinerary legs requires Trips · Edit',
      );
    const trip = await tx.trip.findFirst({
      where: { id: tripId, deletedAt: null, ...this.visibilityScope(user) },
      select: {
        type: true, fetEnabled: true, fetIncluded: true,
        legs: {
          where: { deletedAt: null },
          orderBy: { sequence: 'asc' },
          select: {
            id: true,
            originAirportId: true,
            destinationAirportId: true,
            departureDate: true,
            departureTime: true,
          },
        },
      },
    });
    if (!trip) throw new NotFoundException('Trip not found');
    const ids = trip.legs.map((l) => l.id);
    if (
      new Set(edits.map((l) => l.id)).size !== edits.length ||
      edits.some((l) => !ids.includes(l.id))
    )
      throw new BadRequestException('A leg id does not belong to this trip');
    const legs = trip.legs.map((leg, index) => ({
      id: leg.id,
      originAirportId: leg.originAirportId,
      destinationAirportId: leg.destinationAirportId,
      departureDate: leg.departureDate,
      departureTime: leg.departureTime,
      ...edits.find((edit) => edit.id === leg.id),
      ...(index === 0 && departureTime !== undefined ? { departureTime } : {}),
    }));
    await this.assertAirports(
      legs,
      new Set(
        trip.legs.flatMap((l) => [l.originAirportId, l.destinationAirportId]),
      ),
    );
    this.assertLegs(trip.type, legs);
    const mode = resolveFetMode(user, defaultFetMode(await this.fetLegs(legs)), {}, { mode: trip, defaults: defaultFetMode(await this.fetLegs(trip.legs)) });
    await this.writeLegs(tx, user, tripId, legs, ids);
    await tx.trip.update({
      where: { id: tripId },
      data: { fetEnabled: mode.fetEnabled, fetIncluded: mode.fetIncluded, updatedById: user.id },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: 'trip.updated',
        entityType: 'Trip',
        entityId: tripId,
        metadata: { fields: ['legs'], via: 'itinerary', fetOverrideRetained: mode.fetOverrideRetained },
      },
    });
    return mode.fetOverrideRetained;
  }

  /** Same replace-by-id rule as the legs. */
  private async writePassengers(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUser,
    tripId: string,
    passengers: PassengerInput[],
    existingIds: string[],
  ) {
    const keep = new Set(
      passengers.map((p) => p.id).filter((pid): pid is string => Boolean(pid)),
    );
    const unknown = [...keep].filter((pid) => !existingIds.includes(pid));
    if (unknown.length)
      throw new BadRequestException(
        'A passenger id does not belong to this trip',
      );

    const removed = existingIds.filter((pid) => !keep.has(pid));
    if (removed.length) {
      await tx.tripPassenger.updateMany({
        where: { id: { in: removed } },
        data: { ...archiveData(user.id), updatedById: user.id },
      });
    }

    for (const [index, passenger] of passengers.entries()) {
      const data = {
        sequence: index + 1,
        fullName: passenger.fullName,
        dateOfBirth: passenger.dateOfBirth ?? null,
        passportNumber: passenger.passportNumber ?? null,
        weightLb: passenger.weightLb ?? null,
        updatedById: user.id,
      };
      if (passenger.id) {
        await tx.tripPassenger.update({ where: { id: passenger.id }, data });
      } else {
        await tx.tripPassenger.create({
          data: { ...data, tripId, createdById: user.id },
        });
      }
    }
  }

  private assertConfirmationReady(trip: {
    operatorId?: string | null;
    operatorConfirmed?: boolean;
    departureDate?: Date | null;
    departureTime?: string | null;
    passengerCount?: number | null;
    passengers?: readonly unknown[];
  }): void {
    const missing = [
      !trip.operatorId && 'assign an operator',
      !trip.departureDate && 'add a departure date',
      !(trip.passengerCount && trip.passengerCount > 0) &&
        !trip.passengers?.length &&
        'add passengers',
      !trip.operatorConfirmed && 'tick Operator confirmed',
      !trip.departureTime && 'add a departure time',
    ].filter(Boolean);
    if (missing.length)
      throw new BadRequestException(`Before confirming: ${missing.join(', ')}`);
  }

  /** Latest means most recently created live trip, with deterministic ties. No financial fields. */
  async latestForClient(user: AuthenticatedUser, clientId: string) {
    return this.prisma.trip.findFirst({
      where: { clientId, deletedAt: null, ...this.visibilityScope(user) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        reference: true,
        type: true,
        status: true,
        departureDate: true,
        passengerCount: true,
        assignedBroker: ACTOR_SELECT,
        operator: { select: { name: true } },
        aircraft: { select: { tailNumber: true, model: true } },
        aircraftDescription: true,
        legs: {
          where: { deletedAt: null },
          orderBy: { sequence: 'asc' },
          select: {
            originAirport: AIRPORT_SELECT,
            destinationAirport: AIRPORT_SELECT,
            departureDate: true,
            departureTime: true,
            estimatedArrival: true,
          },
        },
      },
    });
  }

  /**
   * Moves the trip along its lifecycle. A move the lifecycle does not allow is
   * a 400 that names the allowed ones, so the screen can explain rather than
   * just refuse.
   */
  async changeStatus(
    user: AuthenticatedUser,
    id: string,
    dto: ChangeTripStatusInput,
  ) {
    const current = await this.findLive(user, id);
    if (current.status === dto.status) return this.findOne(user, id);
    if (!canMove(current.status, dto.status)) {
      const allowed = allowedNextStatuses(current.status).join(', ');
      throw new BadRequestException(
        `A ${current.status} trip cannot move to ${dto.status}. From here it can move to: ${allowed}.`,
      );
    }

    if (dto.status === TripStatus.CONFIRMED) {
      const approvalBlock = confirmBlockedBy(current.approvalStatus);
      if (approvalBlock) throw new BadRequestException(approvalBlock);
      this.assertConfirmationReady({
        operatorId: current.operatorId,
        operatorConfirmed: Boolean(current.operatorConfirmedAt),
        departureDate: current.departureDate ?? current.legs[0]?.departureDate,
        departureTime: current.legs[0]?.departureTime,
        passengerCount: current.passengerCount,
        passengers: current.passengers,
      });
    }

    if (
      dto.status === TripStatus.IN_FLIGHT ||
      dto.status === TripStatus.COMPLETED
    ) {
      const depDate = current.departureDate ?? current.legs[0]?.departureDate;
      if (depDate && depDate > todayUtc()) {
        const label =
          dto.status === TripStatus.IN_FLIGHT ? 'in-flight' : 'completed';
        throw new BadRequestException(
          `Cannot mark trip as ${label} before its departure date.`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.trip.update({
        where: { id },
        data: { status: dto.status, updatedById: user.id },
      });
      if (dto.status === TripStatus.COMPLETED)
        await earnOnTripCompletion(tx, id, user.id, rows => this.pricedRows(rows,tx));
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'trip.status_changed',
          entityType: 'Trip',
          entityId: id,
          metadata: {
            reference: current.reference,
            from: current.status,
            to: dto.status,
            note: dto.note ?? null,
          },
        },
      });
    });

    return this.findOne(user, id);
  }

  /**
   * Approves a trip waiting for approval, or one that was declined (client
   * feedback 2.1). The route needs `TRIPS · APPROVE`.
   */
  async approve(user: AuthenticatedUser, id: string) {
    const current = await this.findLive(user, id);
    const block = approveBlockedBy(current.approvalStatus);
    if (block) throw new BadRequestException(block);

    await this.prisma.trip.update({
      where: { id },
      data: {
        approvalStatus: TripApprovalStatus.APPROVED,
        approvedAt: new Date(),
        approvedById: user.id,
        rejectionReason: null,
        updatedById: user.id,
      },
    });

    await this.audit.record({
      actorId: user.id,
      action: 'trip.approved',
      entityType: 'Trip',
      entityId: id,
      metadata: { reference: current.reference },
    });

    // The approvers' tasks are answered, and so is a "declined" task the
    // broker had not acted on yet.
    await this.prisma.task.updateMany({
      where: {
        tripId: id,
        status: TaskStatus.TODO,
        deletedAt: null,
        systemKind: {
          in: [TaskSystemKind.TRIP_APPROVAL, TaskSystemKind.TRIP_DECLINED],
        },
      },
      data: {
        status: TaskStatus.COMPLETED,
        completedAt: new Date(),
        updatedById: user.id,
      },
    });

    // Notify broker
    const brokerId = current.assignedBrokerId ?? current.createdById;
    if (brokerId) {
      await this.notifications?.notify([brokerId], {
        kind: NotificationKind.TRIP_APPROVAL_DECIDED,
        title: `Trip TJ-${current.reference} approved`,
        body: `Your trip has been approved.`,
        link: `/dashboard/trips/${id}`,
        actorId: user.id,
      });
    }

    return this.findOne(user, id);
  }

  /**
   * Declines a trip waiting for approval, with a reason (client feedback
   * 2.1). The route needs `TRIPS · APPROVE`. Only a PENDING trip is declined.
   */
  async reject(user: AuthenticatedUser, id: string, dto: RejectTripInput) {
    const current = await this.findLive(user, id);
    const block = rejectBlockedBy(current.approvalStatus);
    if (block) throw new BadRequestException(block);
    const reason = dto.reason?.trim() || 'No reason was given.';

    await this.prisma.trip.update({
      where: { id },
      data: {
        approvalStatus: TripApprovalStatus.REJECTED,
        rejectionReason: reason,
        updatedById: user.id,
      },
    });

    await this.audit.record({
      actorId: user.id,
      action: 'trip.rejected',
      entityType: 'Trip',
      entityId: id,
      metadata: { reference: current.reference, reason },
    });

    // The approvers' tasks are answered.
    await this.prisma.task.updateMany({
      where: {
        tripId: id,
        systemKind: TaskSystemKind.TRIP_APPROVAL,
        status: TaskStatus.TODO,
        deletedAt: null,
      },
      data: {
        status: TaskStatus.COMPLETED,
        completedAt: new Date(),
        updatedById: user.id,
      },
    });

    // Create a task for the broker to address the rejection and send decision email
    const brokerId = current.assignedBrokerId ?? current.createdById;
    if (brokerId) {
      await this.prisma.task.create({
        data: {
          title: `Trip TJ-${current.reference} Approval Declined`,
          systemKind: TaskSystemKind.TRIP_DECLINED,
          description: `Trip TJ-${current.reference} was rejected: ${reason}`,
          status: TaskStatus.TODO,
          priority: TaskPriority.HIGH,
          dueDate: todayUtc(),
          assigneeId: brokerId,
          clientId: current.clientId,
          tripId: id,
          createdById: user.id,
          updatedById: user.id,
        },
      });

      await this.notifications?.notify([brokerId], {
        kind: NotificationKind.TRIP_APPROVAL_DECIDED,
        title: `Trip TJ-${current.reference} declined`,
        body: `${reason}`,
        link: `/dashboard/trips/${id}`,
        actorId: user.id,
      });
    }

    return this.findOne(user, id);
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    this.assertMayArchive(user);
    const [trip] = await this.archiveTrips(user, [id]);
    if (!trip) throw new NotFoundException('Trip not found');
    await this.audit.record({
      actorId: user.id,
      action: 'trip.archived',
      entityType: 'Trip',
      entityId: id,
      metadata: { reference: trip.reference, tasksArchived: trip.taskCount },
    });
  }

  async restore(user: AuthenticatedUser, id: string) {
    this.assertMayArchive(user);
    const [trip] = await this.restoreTrips(user, [id]);
    if (!trip) throw new NotFoundException('Archived trip not found');
    await this.audit.record({
      actorId: user.id,
      action: 'trip.restored',
      entityType: 'Trip',
      entityId: id,
      metadata: { reference: trip.reference, tasksRestored: trip.taskCount },
    });
    return this.findOne(user, id);
  }

  async removeMany(
    user: AuthenticatedUser,
    ids: string[],
  ): Promise<BulkResult> {
    this.assertMayArchive(user);
    const targets = await this.archiveTrips(user, ids);
    if (targets.length) {
      await this.audit.record({
        actorId: user.id,
        action: 'trip.bulk_archived',
        entityType: 'Trip',
        metadata: {
          count: targets.length,
          references: targets.map((row) => row.reference),
          tasksArchived: targets.reduce(
            (total, row) => total + row.taskCount,
            0,
          ),
        },
      });
    }
    return bulkResult(
      ids,
      targets.map((row) => row.id),
    );
  }

  async restoreMany(
    user: AuthenticatedUser,
    ids: string[],
  ): Promise<BulkResult> {
    this.assertMayArchive(user);
    const targets = await this.restoreTrips(user, ids);
    if (targets.length) {
      await this.audit.record({
        actorId: user.id,
        action: 'trip.bulk_restored',
        entityType: 'Trip',
        metadata: {
          count: targets.length,
          references: targets.map((row) => row.reference),
          tasksRestored: targets.reduce(
            (total, row) => total + row.taskCount,
            0,
          ),
        },
      });
    }
    return bulkResult(
      ids,
      targets.map((row) => row.id),
    );
  }

  private async archiveTrips(user: AuthenticatedUser, ids: string[]) {
    const result = await this.prisma.$transaction(async (tx) => {
      const scope = this.visibilityScope(user);
      const targets = await tx.trip.findMany({
        where: { ...scope, id: { in: ids }, deletedAt: null },
        select: { id: true, reference: true },
        orderBy: { id: 'asc' },
      });
      const stamp = archiveData(user.id);
      const archived: Array<{
        id: string;
        reference: number;
        taskCount: number;
      }> = [];
      const cancelled = [] as Prisma.TripTransferGetPayload<{}>[];
      for (const trip of targets) {
        await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${trip.id}::uuid FOR UPDATE`;
        const result = await tx.trip.updateMany({
          where: { ...scope, id: trip.id, deletedAt: null },
          data: { ...stamp, updatedById: user.id },
        });
        if (!result.count) continue;
        cancelled.push(...await this.cancelTransfers(tx, user, trip.id, 'Closed: the trip was archived'));
        const tasks = await tx.task.updateMany({
          where: {
            tripId: trip.id,
            deletedAt: null,
            status: { not: TaskStatus.COMPLETED },
            systemKind: { not: null },
          },
          data: { ...stamp, updatedById: user.id },
        });
        archived.push({ ...trip, taskCount: tasks.count });
      }
      return { archived, cancelled };
    });
    for (const request of result.cancelled) await this.transferNotice(user, request.createdById, request.tripId, 'Transfer cancelled', request.decisionNote ?? 'The trip was archived');
    return result.archived;
  }

  private async restoreTrips(user: AuthenticatedUser, ids: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const scope = this.visibilityScope(user);
      const targets = await tx.trip.findMany({
        where: { ...scope, id: { in: ids }, deletedAt: { not: null } },
        select: {
          id: true,
          reference: true,
          deletedAt: true,
          deletedById: true,
        },
        orderBy: { id: 'asc' },
      });
      const data = { ...restoreData(user.id), updatedById: user.id };
      const restored: Array<{
        id: string;
        reference: number;
        taskCount: number;
      }> = [];
      for (const { id, reference, deletedAt, deletedById } of targets) {
        if (!deletedAt) continue;
        // Check the original archive stamp again so a concurrent restore or
        // new archive cannot make this request restore a different set.
        const result = await tx.trip.updateMany({
          where: { ...scope, id, deletedAt, deletedById },
          data,
        });
        if (!result.count) continue;
        const tasks = await tx.task.updateMany({
          where: {
            tripId: id,
            deletedAt,
            deletedById,
            systemKind: { not: null },
          },
          data,
        });
        restored.push({ id, reference, taskCount: tasks.count });
      }
      return restored;
    });
  }

  // ---- For other modules ------------------------------------------------

  /**
   * A trip as a notes subject (#5's "timeline for trips"): readable within the
   * caller's scope, or 404. Mirrors `ClientsService.subjectRef`.
   */
  async subjectRef(user: AuthenticatedUser, id: string) {
    const trip = await this.prisma.trip.findFirst({
      where: { id, ...this.visibilityScope(user) },
      select: { id: true, reference: true, deletedAt: true },
    });
    if (!trip) throw new NotFoundException('Trip not found');
    return {
      id: trip.id,
      label: `TJ-${trip.reference}`,
      archived: trip.deletedAt !== null,
    };
  }

  /**
   * Whether a trip may carry a client's credit application: it must exist, be
   * visible to the caller, and belong to the same client. Used by the client
   * credits module — "used towards another trip" as a real link.
   */
  async assertCreditTarget(
    user: AuthenticatedUser,
    tripId: string,
    clientId: string,
  ): Promise<void> {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, deletedAt: null, ...this.visibilityScope(user) },
      select: { clientId: true },
    });
    if (!trip) throw new BadRequestException('That trip does not exist');
    if (trip.clientId !== clientId) {
      throw new BadRequestException(
        "Credit can only be applied to one of the same client's trips",
      );
    }
  }

  /** Used by Clients only after it has resolved its own client scope. */
  async pastPassengersForClient(
    user: AuthenticatedUser,
    clientId: string,
    query: QueryClientPassengersInput,
  ) {
    const rows = await this.prisma.tripPassenger.findMany({
      where: {
        deletedAt: null,
        trip: {
          is: { clientId, deletedAt: null, ...this.visibilityScope(user) },
        },
      },
      orderBy: [
        { trip: { departureDate: { sort: 'desc', nulls: 'last' } } },
        { trip: { createdAt: 'desc' } },
        { tripId: 'desc' },
        { sequence: 'asc' },
        { id: 'asc' },
      ],
      select: {
        id: true,
        fullName: true,
        dateOfBirth: true,
        weightLb: true,
        passportNumber: true,
        trip: { select: { reference: true } },
      },
    });
    const unique = uniquePastPassengers(
      rows.map((row) => ({
        id: row.id,
        fullName: row.fullName,
        dateOfBirth: row.dateOfBirth,
        weightLb: row.weightLb,
        passportNumber: row.passportNumber,
        lastTripReference: `TJ-${row.trip.reference}`,
      })),
    );
    const words = query.search?.toLowerCase().split(/\s+/) ?? [];
    const matches = unique.filter((row) =>
      words.every((word) => row.fullName.toLowerCase().includes(word)),
    );
    const { skip, take } = toPrismaPagination(query);
    return paginate(
      matches.slice(skip, skip + take),
      matches.length,
      query.page,
      query.limit,
    );
  }

  /** A request reads its bookings through their owner, in the trip's reach. */
  async convertedForRequests(user: AuthenticatedUser, requestIds: string[]) {
    const result = new Map<string, { id: string; reference: number }>();
    if (!requestIds.length) return result;
    const rows = await this.prisma.trip.findMany({
      where: {
        tripRequestId: { in: requestIds },
        deletedAt: null,
        ...this.visibilityScope(user),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, reference: true, tripRequestId: true },
    });
    for (const row of rows) {
      if (row.tripRequestId && !result.has(row.tripRequestId))
        result.set(row.tripRequestId, { id: row.id, reference: row.reference });
    }
    return result;
  }

  /**
   * Row-level trip visibility as a `where`, for a module whose rows hang off a
   * trip and inherit its scope — Receivables reads an invoice exactly when the
   * caller may read its trip.
   */
  visibleWhere(user: AuthenticatedUser): Prisma.TripWhereInput {
    return this.visibilityScope(user);
  }

  // ---- Schedule (#13) -----------------------------------------------------
  //
  // The calendar is a view over trip legs, so its queries live here, with the
  // trip scope, rather than as a copy of this `where` in the schedule module.

  /** The trip-level half of the calendar's filter: scope, live, and the filters. */
  private scheduleTripWhere(
    user: AuthenticatedUser,
    filter: ScheduleFilter,
  ): Prisma.TripWhereInput {
    return {
      AND: [
        { deletedAt: null },
        this.visibilityScope(user),
        equalsAny(filter, [
          'type',
          'assignedBrokerId',
          'operatorId',
          'aircraftId',
        ]),
        filter.status
          ? { status: filter.status }
          : { status: { not: TripStatus.CANCELLED } },
        filter.search ? this.searchWhere(filter.search) : {},
      ],
    };
  }

  /** Live legs of visible trips departing on a day in [from, to]. */
  private scheduleLegWhere(
    user: AuthenticatedUser,
    filter: ScheduleFilter,
    from: Date,
    to: Date,
  ): Prisma.TripLegWhereInput {
    return {
      deletedAt: null,
      departureDate: { gte: from, lte: to },
      trip: this.scheduleTripWhere(user, filter),
    };
  }

  /**
   * A page of legs in the window, in the order they fly: by day, then by
   * time with an untimed leg last, then by id so a page boundary never swaps
   * two legs on the same minute.
   */
  async scheduleLegs(
    user: AuthenticatedUser,
    filter: ScheduleFilter,
    from: Date,
    to: Date,
    page: { skip: number; take: number },
  ): Promise<{ rows: LegViewRow[]; total: number }> {
    const where = this.scheduleLegWhere(user, filter, from, to);
    const [rows, total] = await Promise.all([
      this.prisma.tripLeg.findMany({
        where,
        skip: page.skip,
        take: page.take,
        orderBy: [
          { departureDate: 'asc' },
          { departureTime: { sort: 'asc', nulls: 'last' } },
          { id: 'asc' },
        ],
        select: LEG_VIEW_SELECT,
      }),
      this.prisma.tripLeg.count({ where }),
    ]);
    return { rows: await this.withLegAmounts(rows), total };
  }

  /** Legs counted per departure day in the window — one grouped query. */
  async scheduleCountsByDay(
    user: AuthenticatedUser,
    filter: ScheduleFilter,
    from: Date,
    to: Date,
  ) {
    const rows = await this.prisma.tripLeg.groupBy({
      by: ['departureDate'],
      where: this.scheduleLegWhere(user, filter, from, to),
      _count: { _all: true },
    });
    return rows
      .filter(
        (row): row is typeof row & { departureDate: Date } =>
          row.departureDate !== null,
      )
      .map((row) => ({ day: row.departureDate, count: row._count._all }));
  }

  /**
   * The calendar's tiles, under the same filters as the calendar. Legs are
   * counted for the days; trips for "in flight", because a round trip in the
   * air is one flight in progress, not two.
   */
  async scheduleStats(
    user: AuthenticatedUser,
    filter: ScheduleFilter,
    windows: { today: Date; tomorrow: Date; weekEnd: Date },
  ) {
    const legs = (from: Date, to: Date, extra: Prisma.TripWhereInput = {}) =>
      this.prisma.tripLeg.count({
        where: {
          deletedAt: null,
          departureDate: { gte: from, lte: to },
          trip: { AND: [this.scheduleTripWhere(user, filter), extra] },
        },
      });
    const [flightsToday, completedToday, nextSevenDays, inFlight] =
      await Promise.all([
        legs(windows.today, windows.today),
        legs(windows.today, windows.today, { status: TripStatus.COMPLETED }),
        legs(windows.tomorrow, windows.weekEnd),
        this.prisma.trip.count({
          where: {
            AND: [
              this.scheduleTripWhere(user, filter),
              { status: TripStatus.IN_FLIGHT },
            ],
          },
        }),
      ]);
    return { flightsToday, inFlight, nextSevenDays, completedToday };
  }

  // ---- Flight Tracking (#14) --------------------------------------------
  //
  // A flight is a trip leg. Its state is set by hand — no provider — and
  // written here, beside the leg it belongs to, under the same trip scope.

  private flightWindowWhere(
    window: FlightWindow | undefined,
    today: Date,
  ): Prisma.TripLegWhereInput {
    const tomorrow = new Date(today.getTime() + DAY_MS);
    switch (window) {
      case 'ACTIVE':
        return {
          OR: [
            { departureDate: { gte: today } },
            {
              flightStatus: {
                in: [FlightStatus.IN_FLIGHT, FlightStatus.DELAYED],
              },
            },
          ],
        };
      case 'TODAY':
        return { departureDate: { gte: today, lt: tomorrow } };
      case 'PAST':
        return { departureDate: { lt: today } };
      default:
        return {};
    }
  }

  private flightWhere(
    user: AuthenticatedUser,
    filter: FlightFilter,
  ): Prisma.TripLegWhereInput {
    let status: Prisma.TripLegWhereInput = {};
    if (filter.flightStatus === 'NONE') status = { flightStatus: null };
    else if (filter.flightStatus)
      status = { flightStatus: filter.flightStatus };
    return {
      AND: [
        { deletedAt: null },
        { trip: this.scheduleTripWhere(user, filter) },
        this.flightWindowWhere(filter.window, filter.today),
        status,
      ],
    };
  }

  /**
   * A page of flights, nearest first — by departure day and time, undated
   * legs last. The past board reads most recent first.
   */
  async flights(
    user: AuthenticatedUser,
    filter: FlightFilter,
    page: { skip: number; take: number },
  ): Promise<{ rows: LegViewRow[]; total: number }> {
    const where = this.flightWhere(user, filter);
    const order = filter.window === 'PAST' ? 'desc' : 'asc';
    const [rows, total] = await Promise.all([
      this.prisma.tripLeg.findMany({
        where,
        skip: page.skip,
        take: page.take,
        orderBy: [
          { departureDate: { sort: order, nulls: 'last' } },
          { departureTime: { sort: order, nulls: 'last' } },
          { id: 'asc' },
        ],
        select: LEG_VIEW_SELECT,
      }),
      this.prisma.tripLeg.count({ where }),
    ]);
    return { rows: await this.withLegAmounts(rows), total };
  }

  /**
   * The board's tiles, under its filters but not its window — each tile is a
   * window of its own. "Landed today" is counted from when the landing was
   * reported, since no arrival day is recorded anywhere else.
   */
  async flightStats(
    user: AuthenticatedUser,
    filter: ScheduleFilter & { today: Date },
  ) {
    const base: Prisma.TripLegWhereInput = {
      deletedAt: null,
      trip: this.scheduleTripWhere(user, filter),
    };
    const tomorrow = new Date(filter.today.getTime() + DAY_MS);
    const count = (where: Prisma.TripLegWhereInput) =>
      this.prisma.tripLeg.count({ where: { AND: [base, where] } });
    const [inFlight, delayed, departingToday, landedToday, awaitingUpdate] =
      await Promise.all([
        count({ flightStatus: FlightStatus.IN_FLIGHT }),
        count({ flightStatus: FlightStatus.DELAYED }),
        count({ departureDate: { gte: filter.today, lt: tomorrow } }),
        count({
          flightStatus: FlightStatus.LANDED,
          flightStatusAt: { gte: filter.today, lt: tomorrow },
        }),
        // Due out today or earlier, and nobody has reported anything about it.
        count({ flightStatus: null, departureDate: { lt: tomorrow } }),
      ]);
    return { inFlight, delayed, departingToday, landedToday, awaitingUpdate };
  }

  /** One flight, archived included — the board's panel and a timeline link to it. */
  async flight(user: AuthenticatedUser, legId: string): Promise<LegViewRow> {
    const row = await this.prisma.tripLeg.findFirst({
      where: { id: legId, trip: this.visibilityScope(user) },
      select: LEG_VIEW_SELECT,
    });
    if (!row) throw new NotFoundException('Flight not found');
    return (await this.withLegAmounts([row]))[0];
  }

  /**
   * A flight as a note subject (#29) — resolved under the trip scope, and
   * read-only once the leg or its trip is archived.
   */
  async flightSubjectRef(user: AuthenticatedUser, legId: string) {
    const leg = await this.prisma.tripLeg.findFirst({
      where: { id: legId, trip: this.visibilityScope(user) },
      select: {
        id: true,
        sequence: true,
        deletedAt: true,
        trip: { select: { reference: true, deletedAt: true } },
      },
    });
    if (!leg) throw new NotFoundException('Flight not found');
    return {
      id: leg.id,
      label: `TJ-${leg.trip.reference} leg ${leg.sequence}`,
      archived: leg.deletedAt !== null || leg.trip.deletedAt !== null,
    };
  }

  /**
   * Records what the desk has heard about a flight. Only the fields sent
   * change. A status change stamps when it was reported and is written to the
   * audit log with its note — that entry is what the flight's timeline
   * replays, so a report is never lost when the next one replaces it.
   *
   * Refused on a cancelled or archived trip: a flight that is not happening
   * has nothing to report.
   */
  async updateFlight(
    user: AuthenticatedUser,
    legId: string,
    dto: FlightUpdateInput,
    afterCommit?: (row: LegViewRow, statusChanged: boolean) => Promise<void>,
  ): Promise<LegViewRow> {
    const leg = await this.prisma.tripLeg.findFirst({
      where: { id: legId, trip: this.visibilityScope(user) },
      select: {
        id: true,
        sequence: true,
        deletedAt: true,
        departureDate: true,
        flightStatus: true,
        estimatedArrival: true,
        trackingUrl: true,
        trip: {
          select: { id: true, reference: true, status: true, deletedAt: true },
        },
      },
    });
    if (!leg) throw new NotFoundException('Flight not found');
    const label = `TJ-${leg.trip.reference}`;
    if (leg.trip.deletedAt || leg.deletedAt) {
      throw new BadRequestException(
        `${label} has been archived. Restore it before reporting on its flights.`,
      );
    }
    if (leg.trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException(
        `${label} is cancelled, so there is no flight to report on.`,
      );
    }

    const statusChanged =
      dto.flightStatus !== undefined && dto.flightStatus !== leg.flightStatus;
    if (
      statusChanged &&
      (dto.flightStatus === FlightStatus.IN_FLIGHT ||
        dto.flightStatus === FlightStatus.LANDED)
    ) {
      if (leg.departureDate && leg.departureDate > todayUtc()) {
        const statusLabel = dto.flightStatus.toLowerCase().replace('_', ' ');
        throw new BadRequestException(
          `Cannot set flight to ${statusLabel} before its departure date.`,
        );
      }
    }

    const fields = (['estimatedArrival', 'trackingUrl'] as const).filter(
      (key) => dto[key] !== undefined && dto[key] !== leg[key],
    );
    if (!statusChanged && fields.length === 0 && !dto.note) {
      throw new BadRequestException(
        'Nothing to report — change the status, the arrival estimate or the link, or add a note.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.tripLeg.update({
        where: { id: legId },
        data: {
          ...(statusChanged
            ? { flightStatus: dto.flightStatus, flightStatusAt: new Date() }
            : {}),
          ...Object.fromEntries(fields.map((key) => [key, dto[key]])),
          updatedById: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: statusChanged ? 'flight.status_changed' : 'flight.updated',
          entityType: 'TripLeg',
          entityId: legId,
          metadata: {
            reference: leg.trip.reference,
            sequence: leg.sequence,
            ...(statusChanged
              ? { from: leg.flightStatus, to: dto.flightStatus }
              : {}),
            fields,
            estimatedArrival:
              dto.estimatedArrival === undefined
                ? leg.estimatedArrival
                : dto.estimatedArrival,
            note: dto.note ?? null,
          },
        },
      });

      if (statusChanged) {
        if (dto.flightStatus === FlightStatus.IN_FLIGHT) {
          if (
            leg.trip.status !== TripStatus.IN_FLIGHT &&
            leg.trip.status !== TripStatus.COMPLETED
          ) {
            await tx.trip.update({
              where: { id: leg.trip.id },
              data: { status: TripStatus.IN_FLIGHT, updatedById: user.id },
            });
            await tx.auditLog.create({
              data: {
                actorId: user.id,
                action: 'trip.status_changed',
                entityType: 'Trip',
                entityId: leg.trip.id,
                metadata: {
                  reference: leg.trip.reference,
                  from: leg.trip.status,
                  to: TripStatus.IN_FLIGHT,
                  reason: 'flight_departed',
                },
              },
            });
          }
        } else if (dto.flightStatus === FlightStatus.LANDED) {
          const unlanded = await tx.tripLeg.count({
            // An unreported leg has no flight status, and SQL's `<> 'LANDED'` is
            // never true for NULL, so it must be counted explicitly.
            where: {
              tripId: leg.trip.id,
              deletedAt: null,
              id: { not: legId },
              OR: [
                { flightStatus: null },
                { flightStatus: { not: FlightStatus.LANDED } },
              ],
            },
          });
          if (unlanded === 0 && leg.trip.status !== TripStatus.COMPLETED) {
            await tx.trip.update({
              where: { id: leg.trip.id },
              data: { status: TripStatus.COMPLETED, updatedById: user.id },
            });
            await tx.auditLog.create({
              data: {
                actorId: user.id,
                action: 'trip.status_changed',
                entityType: 'Trip',
                entityId: leg.trip.id,
                metadata: {
                  reference: leg.trip.reference,
                  from: leg.trip.status,
                  to: TripStatus.COMPLETED,
                  reason: 'all_flights_landed',
                },
              },
            });
            await earnOnTripCompletion(tx, leg.trip.id, user.id, rows => this.pricedRows(rows,tx));
          }
        }
      }
    });

    const result = await this.flight(user, legId);
    await afterCommit?.(result, statusChanged);
    return result;
  }

  /**
   * A live trip, visible to the caller, that a bill can be raised on — a
   * client invoice (Receivables) or an operator payable (Operator Payments) —
   * with its reference, client and operator, or a 400 naming the problem.
   */
  async billingTarget(user: AuthenticatedUser, tripId: string) {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, ...this.visibilityScope(user) },
      select: {
        id: true,
        reference: true,
        clientId: true,
        operatorId: true,
        deletedAt: true,
        basePrice: true,
        fetEnabled: true,
  fetIncluded: true,
        fetRate: true,
        lineItems: true,
      },
    });
    if (!trip) throw new BadRequestException('That trip does not exist');
    if (trip.deletedAt)
      throw new BadRequestException(
        `TJ-${trip.reference} has been archived. Restore it first.`,
      );

    const priced = (await this.pricedRows([{...trip,operatorCost:null}]))[0].figures;
    // Billing is a client-charge projection: internal expenses and profit never leave it.
    const {expensesIncluded:_included,expensesExcluded:_excluded,profit:_profit,grossProfit:_gross,marginPercentage:_margin,...clientPrice}=priced ?? {};

    return {
      ...trip,
      ...clientPrice,
      totalPrice: priced?.totalPrice ?? null,
      amountDue: priced?.amountDue ?? null,
      taxableBase: priced?.taxableBase ?? null,
      creditApplied: priced?.creditApplied ?? null,
      creditBeforeFet: priced?.creditBeforeFet ?? null,
      creditAfterFet: priced?.creditAfterFet ?? null,
      basePrice: priced?.basePrice ?? null,
      fetAmount: priced?.fetAmount ?? null,
      extrasTotal: priced?.extrasTotal ?? null,
    };
  }

  /**
   * A live trip, visible to the caller, that an itinerary document can be
   * built for — its reference — or a 400 naming the problem. Whether it
   * already has one is `ItinerariesService`'s own check (the unique `tripId`),
   * not this method's: "does it exist" and "is it taken" are different
   * questions and the second needs a different message.
   */
  async itineraryTarget(user: AuthenticatedUser, tripId: string) {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, ...this.visibilityScope(user) },
      select: { id: true, reference: true, deletedAt: true },
    });
    if (!trip) throw new BadRequestException('That trip does not exist');
    if (trip.deletedAt)
      throw new BadRequestException(
        `TJ-${trip.reference} has been archived. Restore it first.`,
      );
    return trip;
  }

  /**
   * A live trip a commission can be raised on — its reference, broker and
   * client — or a 400 naming the problem. Unscoped on purpose: raising a
   * commission is MANAGE_COMMISSIONS, which only roles that see every trip
   * hold.
   */
  async commissionTarget(tripId: string) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        reference: true,
        assignedBrokerId: true,
        clientId: true,
        deletedAt: true,
      },
    });
    if (!trip) throw new BadRequestException('That trip does not exist');
    if (trip.deletedAt)
      throw new BadRequestException(
        `TJ-${trip.reference} has been archived. Restore it first.`,
      );
    return trip;
  }

  /**
   * Whether a portal referral may be marked as having booked this trip: it
   * must be live, visible to the caller, and for the referral's own client —
   * a referral cannot claim somebody else's booking (and its commission).
   */
  async assertReferralTarget(
    user: AuthenticatedUser,
    tripId: string,
    clientId: string,
  ): Promise<void> {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, deletedAt: null, ...this.visibilityScope(user) },
      select: { clientId: true, reference: true },
    });
    if (!trip) throw new BadRequestException('That trip does not exist');
    if (trip.clientId !== clientId) {
      throw new BadRequestException(
        `TJ-${trip.reference} is for a different client than this referral`,
      );
    }
  }

  /**
   * Live trips counted per operator / aircraft / broker, for the dependants'
   * second pass. One grouped query each — never a count per row.
   */
  async countByOperator(operatorIds: string[]) {
    return this.countBy('operatorId', operatorIds);
  }

  async countByAircraft(aircraftIds: string[]) {
    return this.countBy('aircraftId', aircraftIds);
  }

  /**
   * Live, uncancelled trips with a live leg departing from or arriving at one
   * airport, for the airport's detail (#5's second pass). Desk-wide, like the
   * operator and aircraft counts: a fact about the airport, not a list of
   * trips. A round trip through the airport counts once.
   */
  async countThroughAirport(airportId: string) {
    const yearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
    const where: Prisma.TripWhereInput = {
      deletedAt: null,
      status: { not: TripStatus.CANCELLED },
      legs: {
        some: {
          deletedAt: null,
          OR: [
            { originAirportId: airportId },
            { destinationAirportId: airportId },
          ],
        },
      },
    };
    const [total, thisYear] = await this.prisma.$transaction([
      this.prisma.trip.count({ where }),
      this.prisma.trip.count({
        where: { ...where, departureDate: { gte: yearStart } },
      }),
    ]);
    return { total, thisYear };
  }

  /** Active (not completed, not cancelled) trips per broker. */
  async activeCountByBroker(brokerIds: string[]) {
    if (brokerIds.length === 0) return new Map<string, number>();
    const rows = await this.prisma.trip.groupBy({
      by: ['assignedBrokerId'],
      where: {
        assignedBrokerId: { in: brokerIds },
        deletedAt: null,
        status: { in: [...ACTIVE_STATUSES] },
      },
      _count: { _all: true },
    });
    return new Map(
      rows.map((row) => [row.assignedBrokerId as string, row._count._all]),
    );
  }

  private async countBy(field: 'operatorId' | 'aircraftId', ids: string[]) {
    if (ids.length === 0)
      return new Map<string, { total: number; thisYear: number }>();
    const yearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
    const where = {
      [field]: { in: ids },
      deletedAt: null,
      status: { not: TripStatus.CANCELLED },
    };
    const [total, thisYear] = await Promise.all([
      this.prisma.trip.groupBy({ by: [field], where, _count: { _all: true } }),
      this.prisma.trip.groupBy({
        by: [field],
        where: { ...where, departureDate: { gte: yearStart } },
        _count: { _all: true },
      }),
    ]);
    const year = new Map(
      thisYear.map((row) => [row[field] as string, row._count._all]),
    );
    return new Map(
      total.map((row) => [
        row[field] as string,
        {
          total: row._count._all,
          thisYear: year.get(row[field] as string) ?? 0,
        },
      ]),
    );
  }
}
