import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { TripsService } from '../trips/trips.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { Action, Module, canDo } from '../../common/authorization/access.js';
import { type AuthenticatedUser, paginate } from '../../common/types/api.types.js';
import { ARCHIVE_SELECT, ARCHIVE_ACTOR_SELECT, archiveData, archiveFilter, restoreData } from '../../common/database/archive.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { bulkResult } from '../../common/dto/bulk.dto.js';
import { equalsAny, orderByField, searchAcross } from '../../common/database/filters.js';
import { uploadIdFrom } from '../../common/dto/uploads.js';
import { toCents } from '../../common/money/cents.js';
import { toFile, EXPORT_CONTENT_TYPES, type Column } from '../../common/export/tabular.js';
import { expenseTotals, expensesByCategory, expenseCategoryLabel } from './trip-expenses.amounts.js';
import type { CreateExpense, UpdateExpense, QueryExpenses, IncludeExpenses } from './trip-expenses.dto.js';

const ACTOR = { select: { id: true, firstName: true, lastName: true } } as const;
const EXPENSE_SELECT = {
  id: true, tripId: true, category: true, description: true, amount: true, incurredOn: true,
  includedInProfit: true, receiptUploadId: true,
  receiptUpload: { select: { filename: true, contentType: true, size: true, deletedAt: true } },
  trip: { select: { id: true, reference: true, departureDate: true, status: true,
    client: { select: { id: true, firstName: true, lastName: true, companyName: true } },
    assignedBroker: ACTOR } },
  createdAt: true, createdById: true, createdBy: ACTOR, updatedAt: true, updatedById: true,
  ...ARCHIVE_SELECT, ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.TripExpenseSelect;
type ExpenseRow = Prisma.TripExpenseGetPayload<{ select: typeof EXPENSE_SELECT }>;
const view = (row: ExpenseRow) => ({ ...row, amount: Number(row.amount),
  receiptUrl: row.receiptUploadId ? `/api/uploads/${row.receiptUploadId}` : null,
  receiptFileUrl: row.receiptUploadId ? `/api/trip-expenses/${row.id}/receipt` : null,
});

@Injectable()
export class TripExpensesService {
  constructor(private readonly prisma: PrismaService,
    @Inject(forwardRef(() => TripsService)) private readonly trips: Pick<TripsService, 'visibleWhere' | 'expenseTarget'>,
    private readonly uploads: UploadsService) {}

  private where(user: AuthenticatedUser, q: QueryExpenses): Prisma.TripExpenseWhereInput {
    const reference = /^(?:TJ-)?(\d{1,9})$/i.exec(q.search ?? '')?.[1];
    return { AND: [
      archiveFilter(q.archived), { trip: this.trips.visibleWhere(user) },
      equalsAny(q, ['tripId', 'category', 'includedInProfit']),
      q.clientId ? { trip: { clientId: q.clientId } } : {},
      q.brokerId ? { trip: { assignedBrokerId: q.brokerId } } : {},
      q.hasReceipt === undefined ? {} : { receiptUploadId: q.hasReceipt ? { not: null } : null },
      q.from || q.to ? { trip: { departureDate: { gte: q.from, lte: q.to } } } : {},
      q.search ? { OR: [searchAcross(q.search, ['description']), ...(reference ? [{ trip: { reference: Number(reference) } }] : [])] } : {},
    ] };
  }
  private approve(user: AuthenticatedUser, input: { includedInProfit?: boolean }) {
    if (input.includedInProfit !== undefined && !canDo(user.access, Module.EXPENSES, Action.APPROVE))
      throw new ForbiddenException('You need EXPENSES · APPROVE to include / exclude expenses from profit');
  }
  private async receiptId(user: AuthenticatedUser, url: string) {
    const id = uploadIdFrom(url)!;
    const upload = await this.uploads.findOne(user, id).catch(() => null);
    if (!upload || upload.archived) throw new BadRequestException('That receipt does not exist');
    if (!upload.contentType.startsWith('image/') && upload.contentType !== 'application/pdf')
      throw new BadRequestException('A receipt must be a photo or PDF');
    return id;
  }
  private async row(user: AuthenticatedUser, id: string, db: Prisma.TransactionClient = this.prisma) {
    const row = await db.tripExpense.findFirst({ where: { id, trip: this.trips.visibleWhere(user) }, select: EXPENSE_SELECT });
    if (!row) throw new NotFoundException('Expense not found');
    return row;
  }
  private async writableRow(user: AuthenticatedUser,id: string,tx: Prisma.TransactionClient) {
    const first = await this.row(user,id,tx);
    await this.trips.expenseTarget(user,first.tripId,tx,true);
    return this.row(user,id,tx);
  }
  private audit(db: Prisma.TransactionClient, actor: AuthenticatedUser, row: Pick<ExpenseRow,'id'|'tripId'|'category'|'amount'>, action: string) {
    return db.auditLog.create({ data: { actorId: actor.id, entityType: 'Trip', entityId: row.tripId,
      action: `trip.expense_${action}`, metadata: { expenseId: row.id, category: row.category, amount: Number(row.amount) } } });
  }
  async findAll(user: AuthenticatedUser, q: QueryExpenses) {
    const where = this.where(user,q);
    const [rows,total] = await Promise.all([
      this.prisma.tripExpense.findMany({ where, ...toPrismaPagination(q), orderBy: [orderByField(q.sortBy,q.sortOrder), { id:'desc' }], select: EXPENSE_SELECT }),
      this.prisma.tripExpense.count({ where }),
    ]);
    return paginate(rows.map(view),total,q.page,q.limit);
  }
  async stats(user: AuthenticatedUser, q: QueryExpenses) {
    return expenseTotals(await this.prisma.tripExpense.findMany({ where: this.where(user,q), select: { amount:true, includedInProfit:true } }));
  }
  async findOne(user: AuthenticatedUser,id: string) { return view(await this.row(user,id)); }
  async create(user: AuthenticatedUser,input: CreateExpense) {
    this.approve(user,input);
    const receiptUploadId = input.receiptUrl ? await this.receiptId(user,input.receiptUrl) : undefined;
    const { receiptUrl: _url, ...data } = input;
    const id = await this.prisma.$transaction(async tx => {
      await this.trips.expenseTarget(user,input.tripId,tx);
      const row = await tx.tripExpense.create({ data: { ...data, receiptUploadId, createdById:user.id, updatedById:user.id }, select: EXPENSE_SELECT });
      await this.audit(tx,user,row,'added'); return row.id;
    });
    return this.findOne(user,id);
  }
  async update(user: AuthenticatedUser,id: string,input: UpdateExpense) {
    this.approve(user,input);
    await this.prisma.$transaction(async tx => {
      const row = await this.writableRow(user,id,tx);
      // Checked only when it changes: the stored receipt may be a file this
      // editor could not read on its own (AGENTS: validate a link only when it moves).
      const sent = input.receiptUrl ? uploadIdFrom(input.receiptUrl) : input.receiptUrl;
      const receiptUploadId = sent === undefined ? undefined : sent === null ? null
        : sent === row.receiptUploadId ? sent : await this.receiptId(user,input.receiptUrl!);
      if (row.deletedAt) throw new BadRequestException('Restore this expense before editing');
      if (input.tripId && input.tripId !== row.tripId) throw new BadRequestException('An expense cannot move to another trip; archive and re-add it');
      if ((input.category ?? row.category) === 'OTHER' && !(input.description === undefined ? row.description : input.description))
        throw new BadRequestException({ description:'Enter a description for Other' });
      const { receiptUrl: _url, tripId: _trip, ...data } = input;
      const changed = await tx.tripExpense.update({ where:{id}, data:{ ...data, receiptUploadId, updatedById:user.id }, select:EXPENSE_SELECT });
      await this.audit(tx,user,changed,'changed');
      if (changed.includedInProfit !== row.includedInProfit) await this.audit(tx,user,changed,changed.includedInProfit?'included':'excluded');
    });
    return this.findOne(user,id);
  }
  async archive(user: AuthenticatedUser,id: string,restore = false) {
    await this.prisma.$transaction(async tx => {
      const row = await this.writableRow(user,id,tx);
      if (restore !== !!row.deletedAt) throw new BadRequestException(restore ? 'Expense is already live' : 'Expense is already archived');
      await tx.tripExpense.update({ where:{id},data:{ ...(restore ? restoreData(user.id) : archiveData(user.id)), updatedById:user.id } });
      await this.audit(tx,user,row,restore ? 'restored' : 'archived');
    });
    return this.findOne(user,id);
  }
  async bulk(user: AuthenticatedUser,ids: string[],restore = false) {
    const found = await this.prisma.$transaction(async tx => {
      const rows = await tx.tripExpense.findMany({ where:{ AND:[{id:{in:ids}},archiveFilter(restore),{trip:this.trips.visibleWhere(user)}] },select:EXPENSE_SELECT,orderBy:[{tripId:'asc'},{id:'asc'}] });
      const changed: string[] = [];
      for (const found of rows) {
        const row = await this.writableRow(user,found.id,tx);
        const result = await tx.tripExpense.updateMany({where:{id:row.id,...archiveFilter(restore)},data:{...(restore ? restoreData(user.id):archiveData(user.id)),updatedById:user.id}});
        if (result.count) { await this.audit(tx,user,row,restore?'restored':'archived'); changed.push(row.id); }
      }
      return changed;
    });
    return bulkResult(ids,found);
  }
  async include(user: AuthenticatedUser,input: IncludeExpenses) {
    this.approve(user,{includedInProfit:input.included});
    return this.prisma.$transaction(async tx => {
      await this.trips.expenseTarget(user,input.tripId,tx,true);
      const rows = await tx.tripExpense.findMany({where:{tripId:input.tripId,deletedAt:null,...(input.ids ? {id:{in:input.ids}}:{})},select:{id:true}});
      if (input.ids && rows.length !== input.ids.length) throw new BadRequestException('Choose live expenses on this trip');
      const changed = await tx.tripExpense.updateMany({where:{id:{in:rows.map(r=>r.id)},includedInProfit:!input.included},data:{includedInProfit:input.included,updatedById:user.id}});
      await tx.auditLog.create({data:{actorId:user.id,entityType:'Trip',entityId:input.tripId,action:input.included?'trip.expense_included':'trip.expense_excluded',metadata:{count:changed.count}}});
      return { count:changed.count };
    });
  }
  /** Third sanctioned vouched read: the scoped expense vouches for this exact file. */
  async openReceipt(user: AuthenticatedUser,id: string) {
    const row = await this.row(user,id);
    if (!row.receiptUploadId) throw new NotFoundException('No receipt on file');
    return this.uploads.openVouched(row.receiptUploadId);
  }
  private async amountsByTrip(ids: string[],included: boolean,db: Prisma.TransactionClient = this.prisma) {
    const map = new Map<string,number>();
    if (!ids.length) return map;
    const rows = await db.tripExpense.findMany({where:{tripId:{in:[...new Set(ids)]},deletedAt:null,includedInProfit:included},select:{tripId:true,amount:true}});
    for (const row of rows) map.set(row.tripId,(map.get(row.tripId) ?? 0)+toCents(row.amount));
    return map;
  }
  includedByTrip(ids: string[],db?: Prisma.TransactionClient) { return this.amountsByTrip(ids,true,db); }
  excludedByTrip(ids: string[],db?: Prisma.TransactionClient) { return this.amountsByTrip(ids,false,db); }
  /** Trip owner supplies scoped IDs by departure window; incurredOn never counts money. */
  async categoriesForTrips(ids: string[]) {
    const rows = ids.length ? await this.prisma.tripExpense.findMany({where:{tripId:{in:ids},deletedAt:null},select:{category:true,amount:true,includedInProfit:true}}) : [];
    return { ...expenseTotals(rows), categories:expensesByCategory(rows) };
  }
  async export(user: AuthenticatedUser,q: QueryExpenses,format: 'csv'|'xlsx') {
    const rows = (await this.prisma.tripExpense.findMany({where:this.where(user,q),orderBy:[orderByField(q.sortBy,q.sortOrder),{id:'desc'}],select:EXPENSE_SELECT})).map(view);
    const kind = format === 'xlsx' ? 'XLSX' : 'CSV';
    return { body:await toFile(kind,EXPORT_COLUMNS,rows,'Expenses'),contentType:EXPORT_CONTENT_TYPES[kind],filename:`expenses.${format}` };
  }
}
const EXPORT_COLUMNS: Column<ReturnType<typeof view>>[] = [
  {header:'Trip',value:r=>`TJ-${r.trip.reference}`},
  {header:'Client',value:r=>r.trip.client.companyName || [r.trip.client.firstName,r.trip.client.lastName].filter(Boolean).join(' ')},
  {header:'Broker',value:r=>r.trip.assignedBroker ? `${r.trip.assignedBroker.firstName} ${r.trip.assignedBroker.lastName}` : null},
  {header:'Category',value:r=>expenseCategoryLabel(r.category)},{header:'Description',value:r=>r.description},
  {header:'Amount',value:r=>r.amount,numberFormat:'#,##0.00'},
  {header:'Incurred on',value:r=>r.incurredOn?.toISOString().slice(0,10) ?? null},
  {header:'Included in profit',value:r=>r.includedInProfit?'Yes':'No'},
  {header:'Receipt',value:r=>r.receiptUpload?.filename ?? null},
];

