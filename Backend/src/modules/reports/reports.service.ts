import { companySlug } from '../../common/files/filename.js';
import { TripExpensesService } from '../trip-expenses/trip-expenses.service.js';
import { Action, Module, canDo } from '../../common/authorization/access.js';
import { ReimbursementsService } from '../reimbursements/reimbursements.service.js';
import { Injectable, Optional } from '@nestjs/common';
import { paginate, type AuthenticatedUser } from '../../common/types/api.types.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { todayUtc } from '../../common/money/settlement.js';
import {
  EXPORT_CONTENT_TYPES,
  EXPORT_EXTENSIONS,
  toFile, toCsv, toMultiSheetXlsx,
  type Column,
} from '../../common/export/tabular.js';
import { TripsService } from '../trips/trips.service.js';
import { ReceivablesService } from '../receivables/receivables.service.js';
import { OperatorPaymentsService } from '../operator-payments/operator-payments.service.js';
import { tallyTrips } from '../trips/trips.figures.js';
import { netProfit } from '../commissions/commissions.amounts.js';
import { fromCents } from '../../common/money/cents.js';
import { SettingsService } from '../settings/settings.service.js';
import { PDF_CONTENT_TYPE } from '../../common/pdf/pdf.document.js';
import { renderOperationsReportPdf } from '../../common/pdf/pdf.templates.js';
import { bucketSpan, isoDay, rankBy, seriesBuckets, tallyByBucket, windowFromDays } from './reports.window.js';
import type {
  ReportExportInput,
  ReportRankingInput,
  ReportSeriesInput,
  ReportWindowInput,
} from './dto/reports.dto.js';

type ReportTrip = Awaited<ReturnType<TripsService['reportRows']>>[number];

const personName = (person: { firstName: string; lastName: string } | null) =>
  person ? `${person.firstName} ${person.lastName}`.trim() : null;

const clientName = (client: ReportTrip['client']) =>
  `${client.firstName ?? ''} ${client.lastName ?? ''}`.trim() || client.companyName || null;

const airportCode = (airport: { icao: string; iata: string | null }) => airport.icao || airport.iata || '';

/** The figures every ranking row and the summary carry, named for the screen. */
const money = (tally: ReturnType<typeof tallyTrips>) => ({
  tripCount: tally.tripCount,
  pricedCount: tally.pricedCount,
  revenue: tally.revenue,
  profit: tally.profit,
  profitTripCount: tally.profitTripCount,
  marginPercentage: tally.marginPercentage,
});

/**
 * B14a (A1): commissions and Tribeca's net profit, over the trips whose
 * profit and commissions are both known. Absent (null) without Commissions ·
 * View — the tally was then made without them.
 */
const netMoney = (tally: ReturnType<typeof tallyTrips>) => ({
  commissions: tally.commissions,
  netProfit: tally.netProfit,
  netProfitTripCount: tally.commissions === null ? null : tally.netProfitTripCount,
});

const seesCommissions = (user: AuthenticatedUser) => canDo(user.access, Module.COMMISSIONS, Action.VIEW);

/**
 * Reports (#23). Stores nothing and prices nothing: every trip is read
 * through Trips with its own computed figures, every payment through
 * Receivables and every bill through Operator Payments, each in the caller's
 * scope. Which date each figure counts by is set out in `reports.window.ts`.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly trips: TripsService,
    private readonly receivables: ReceivablesService,
    private readonly operatorPayments: OperatorPaymentsService,
    private readonly settings: SettingsService,
    @Optional() private readonly expenses?: TripExpensesService,
    @Optional() private readonly reimbursements?: ReimbursementsService,
  ) {}

  /** The tiles and the financial summary for the window. */
  async summary(user: AuthenticatedUser, query: ReportWindowInput) {
    const window = windowFromDays(query.from, query.to);
    const [trips, collected, receivables, payables, allTime, uninvoiced, otherInvoiced] = await Promise.all([
      this.trips.reportRows(user, window),
      this.receivables.collectedBetween(user, window.from, window.to),
      this.receivables.stats(user, {}),
      this.operatorPayments.stats(user, {}),
      this.trips.reportCount(user),
      this.receivables.uninvoiced(user),
      this.receivables.otherInvoiced(user, window),
    ]);
    const tally = tallyTrips(
      trips.map((trip) => trip.figures),
      seesCommissions(user) ? trips.map((trip) => trip.commissionsCents) : undefined,
    );
    // Accounting costs use these scoped departing trips, never the expense's incurredOn.
    const expenses = canDo(user.access,Module.EXPENSES,Action.VIEW) ? await this.expenses?.categoriesForTrips(trips.map(t=>t.id)) : null;

    return {
      from: isoDay(query.from),
      to: isoDay(query.to),
      /** By departure date: booked and flown trips leaving in the window. */
      ...money(tally),
      ...netMoney(tally),
      ...(canDo(user.access,Module.REIMBURSEMENTS,Action.VIEW) ? {reimbursementsPaid: fromCents((await this.reimbursements!.movementTotals(user,{from:query.from,to:query.to,order:'desc'})).cents)} : {}),
      expensesIncluded: expenses?.included ?? null,
      expensesExcluded: expenses?.excluded ?? null,
      expensesByCategory: expenses?.categories ?? null,
      /** FET charged on those same trips. */
      fetCharged: tally.fet,
      otherInvoiced,
      /** Null with nothing to divide — never a zero average. */
      averageRevenue: tally.pricedCount ? Math.round((tally.revenue / tally.pricedCount) * 100) / 100 : null,
      averageProfit: tally.profitTripCount
        ? Math.round((tally.profit / tally.profitTripCount) * 100) / 100
        : null,
      /** By payment date: money that arrived in the window, and the FET inside it. */
      collected,
      /** As they stand today, whatever the window. */
      outstanding: { receivables: receivables.outstanding, uninvoiced, payables: payables.outstanding },
      /** For the export dialog: operations in this window, and on record in all. */
      operations: { window: tally.tripCount, allTime },
    };
  }

  /** The two charts: revenue, profit and trips per week, month or year. */
  async series(user: AuthenticatedUser, query: ReportSeriesInput) {
    const buckets = seriesBuckets(query.bucket, query.on ?? todayUtc());
    const trips = await this.trips.reportRows(user, bucketSpan(buckets));
    return {
      bucket: query.bucket,
      points: tallyByBucket(buckets, trips).map(({ start, ...tally }) => ({ start, ...money(tally) })),
    };
  }

  async brokers(user: AuthenticatedUser, query: ReportRankingInput) {
    const trips = await this.trips.reportRows(user, windowFromDays(query.from, query.to));
    const ranked = rankBy(
      trips,
      (trip) => trip.assignedBroker?.id ?? '',
      // Null is a trip nobody is assigned — shown as such, never credited to anyone.
      (trip) => trip.assignedBroker,
      seesCommissions(user),
    ).map((row) => ({ broker: row.subject, ...money(row), ...netMoney(row) }));
    return this.page(ranked, query);
  }

  async clients(user: AuthenticatedUser, query: ReportRankingInput) {
    const trips = await this.trips.reportRows(user, windowFromDays(query.from, query.to));
    const ranked = rankBy(
      trips,
      (trip) => trip.client.id,
      (trip) => trip.client,
    ).map((row) => ({ client: row.subject, ...money(row) }));
    return this.page(ranked, query);
  }

  async routes(user: AuthenticatedUser, query: ReportRankingInput) {
    const trips = await this.trips.reportRows(user, windowFromDays(query.from, query.to));
    const ranked = rankBy(
      trips.filter((trip) => trip.route !== null),
      (trip) => `${trip.route!.origin.id}>${trip.route!.destination.id}`,
      (trip) => trip.route!,
    ).map((row) => ({ origin: row.subject.origin, destination: row.subject.destination, ...money(row) }));
    return this.page(ranked, query);
  }

  private page<T>(rows: T[], query: ReportRankingInput) {
    const { skip, take } = toPrismaPagination(query);
    return paginate(rows.slice(skip, skip + take), rows.length, query.page, query.limit);
  }

  /** Every operation in the window — or on record — as a CSV or Excel file. */
  async export(user: AuthenticatedUser, query: ReportExportInput) {
    const window = query.from && query.to ? windowFromDays(query.from, query.to) : null;
    const trips = await this.trips.reportRows(user, window);
    const otherInvoiced = await this.receivables.otherInvoiced(user, window);
    const reimbursementsPaid = canDo(user.access,Module.REIMBURSEMENTS,Action.VIEW) ? fromCents((await this.reimbursements!.movementTotals(user,{from:query.from,to:query.to,order:'desc'})).cents) : undefined;
    const mayExpenses = canDo(user.access,Module.EXPENSES,Action.VIEW);
    const mayCommissions = seesCommissions(user);
    const expenses = mayExpenses ? await this.expenses?.categoriesForTrips(trips.map(t=>t.id)) : null;
    if (query.format === 'PDF') {
      const span = query.from && query.to ? `${isoDay(query.from)}-to-${isoDay(query.to)}` : 'all';
      const tally = tallyTrips(trips.map((t) => t.figures), mayCommissions ? trips.map(t => t.commissionsCents) : undefined);
      const fetTotal = trips.reduce((acc, t) => acc + (t.figures?.fetAmount ?? 0), 0);
      const branding = await this.settings.documentBranding();
      const body = await renderOperationsReportPdf(
        {
          periodLabel: query.from && query.to ? `${isoDay(query.from)} – ${isoDay(query.to)}` : 'All Time Operations',
          rows: trips.map((trip) => ({
            reference: `TJ-${trip.reference}`,
            departure: trip.departureDate ? isoDay(trip.departureDate) : null,
            status: trip.status,
            client: clientName(trip.client),
            broker: personName(trip.assignedBroker),
            route: trip.route ? `${airportCode(trip.route.origin)} - ${airportCode(trip.route.destination)}` : null,
            aircraft: trip.aircraft ? `${trip.aircraft.tailNumber} (${trip.aircraft.model})` : trip.aircraftDescription,
            operator: trip.operator?.name ?? null,
            revenue: trip.figures?.totalPrice ?? null,
            fet: trip.figures?.fetAmount ?? null,
            operatorCost: trip.figures?.operatorCost ?? null,
            profit: trip.figures?.profit ?? null,
            marginPercentage: trip.figures?.marginPercentage ?? null,
            ...(mayCommissions ? {
              commissions: trip.commissionsCents == null ? null : fromCents(trip.commissionsCents),
              netProfit: netProfit(trip.figures?.profit ?? null, trip.commissionsCents),
            } : {}),
          })),
          expenses: expenses ?? undefined,
          totals: {
            otherInvoiced,
            reimbursementsPaid,
            tripCount: tally.tripCount,
            revenue: tally.revenue,
            fet: fetTotal,
            profit: tally.profit,
            marginPercentage: tally.marginPercentage,
            ...(mayCommissions ? { commissions: tally.commissions, netProfit: tally.netProfit,
              netProfitTripCount: tally.netProfitTripCount } : {}),
          },
        },
        branding,
      );
      return {
        body,
        contentType: PDF_CONTENT_TYPE,
        filename: `${companySlug(branding.companyName)}-operations-${span}.pdf`,
      };
    }
    const columns: Column<ReportTrip | null>[] = [...[...OPERATION_COLUMNS, ...(mayExpenses ? EXPENSE_OPERATION_COLUMNS : []), ...(mayCommissions ? COMMISSION_OPERATION_COLUMNS : [])].map((col) => ({ ...col, value: (row: ReportTrip | null) => row ? col.value(row) : col.header === 'Trip' ? 'Other invoiced (no trip)' : null })),
      { header: 'Other invoiced (no trip)', value: (row) => row === null ? otherInvoiced : null, numberFormat: MONEY_FORMAT },
      ...(reimbursementsPaid === undefined ? [] : [{header:'Reimbursements paid (overhead)',value:(row:ReportTrip|null)=>row===null?reimbursementsPaid:null,numberFormat:MONEY_FORMAT}])];
    let body = await toFile(query.format, columns, [...trips, null], 'Operations');
    if (expenses) {
      if (query.format === 'XLSX') body = await toMultiSheetXlsx([
        {sheetName:'Operations',columns,rows:[...trips,null]},
        {sheetName:'Expenses by category',columns:CATEGORY_COLUMNS,rows:expenses.categories},
      ]);
      else body = Buffer.concat([body,Buffer.from('\r\nExpenses by category\r\n'),toCsv(CATEGORY_COLUMNS,expenses.categories).subarray(3)]);
    }
    const span = query.from && query.to ? `${isoDay(query.from)}-to-${isoDay(query.to)}` : 'all';
    return {
      body,
      contentType: EXPORT_CONTENT_TYPES[query.format],
      filename: `${companySlug((await this.settings.read()).companyName)}-operations-${span}.${EXPORT_EXTENSIONS[query.format]}`,
    };
  }
}

const MONEY_FORMAT = '#,##0.00';

/** One row per trip, the figures each trip's own. Blank where a figure is unknown — never zero. */
const OPERATION_COLUMNS: Column<ReportTrip>[] = [
  { header: 'Trip', value: (trip) => `TJ-${trip.reference}`, width: 10 },
  { header: 'Departure', value: (trip) => (trip.departureDate ? isoDay(trip.departureDate) : null), width: 12 },
  { header: 'Status', value: (trip) => trip.status },
  { header: 'Client', value: (trip) => clientName(trip.client), width: 24 },
  { header: 'Broker', value: (trip) => personName(trip.assignedBroker), width: 20 },
  {
    header: 'Route',
    value: (trip) =>
      trip.route ? `${airportCode(trip.route.origin)} - ${airportCode(trip.route.destination)}` : null,
    width: 14,
  },
  {
    header: 'Aircraft',
    value: (trip) =>
      trip.aircraft ? `${trip.aircraft.tailNumber} (${trip.aircraft.model})` : trip.aircraftDescription,
    width: 24,
  },
  { header: 'Operator', value: (trip) => trip.operator?.name ?? null, width: 22 },
  { header: 'Revenue', value: (trip) => trip.figures?.totalPrice ?? null, numberFormat: MONEY_FORMAT },
  { header: 'FET', value: (trip) => trip.figures?.fetAmount ?? null, numberFormat: MONEY_FORMAT },
  { header: 'Operator Cost', value: (trip) => trip.figures?.operatorCost ?? null, numberFormat: MONEY_FORMAT },
  { header: 'Profit (after expenses)', value: (trip) => trip.figures?.profit ?? null, numberFormat: MONEY_FORMAT },
  { header: 'Margin %', value: (trip) => trip.figures?.marginPercentage ?? null, numberFormat: '0.0' },
];

const EXPENSE_OPERATION_COLUMNS: Column<ReportTrip>[] = [
  {header:'Expenses included',value:t=>t.figures?.expensesIncluded ?? null,numberFormat:MONEY_FORMAT},
  {header:'Expenses excluded',value:t=>t.figures?.expensesExcluded ?? null,numberFormat:MONEY_FORMAT},
];
/** B14a: per trip, its commissions and Tribeca's net profit; blank when either is unknown. */
const COMMISSION_OPERATION_COLUMNS: Column<ReportTrip>[] = [
  { header: 'Commissions', value: (t) => (t.commissionsCents === null ? null : fromCents(t.commissionsCents)), numberFormat: MONEY_FORMAT },
  { header: 'Tribeca net profit', value: (t) => netProfit(t.figures?.profit ?? null, t.commissionsCents), numberFormat: MONEY_FORMAT },
];
type ExpenseCategoryRow = Awaited<ReturnType<TripExpensesService['categoriesForTrips']>>['categories'][number];
const CATEGORY_COLUMNS: Column<ExpenseCategoryRow>[] = [
  {header:'Category',value:r=>r.label},{header:'Count',value:r=>r.count},
  {header:'Included',value:r=>r.included,numberFormat:MONEY_FORMAT},
  {header:'Excluded',value:r=>r.excluded,numberFormat:MONEY_FORMAT},
  {header:'Total',value:r=>r.total,numberFormat:MONEY_FORMAT},
];
