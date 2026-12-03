import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Inject,
  forwardRef,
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
import { equalsAny, orderByField } from '../../common/database/filters.js';
import {
  ARCHIVE_ACTOR_SELECT,
  ARCHIVE_SELECT,
  archiveData,
  archiveFilter,
  restoreData,
} from '../../common/database/archive.js';
import { Action, Module, canDo } from '../../common/authorization/access.js';
import { CreditEntryType } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ClientsService } from '../clients/clients.service.js';
import { type TripCredits } from '../quotes/quotes.pricing.js';
import { TripsService } from '../trips/trips.service.js';
import {
  fromCents,
  overdraws,
  summarise,
  toCents,
  type CreditSummary,
} from './client-credits.balance.js';
import type {
  CreateClientCreditInput,
  QueryClientCreditsInput,
  UpdateClientCreditInput,
} from './dto/client-credit.dto.js';

const ACTOR_SELECT = {
  select: { id: true, firstName: true, lastName: true, email: true },
} satisfies Prisma.UserDefaultArgs;

/** Explicit select, never a bare row spread. */
const CREDIT_SELECT = {
  id: true,
  clientId: true,
  type: true,
  amount: true,
  occurredAt: true,
  reason: true,
  reference: true,
  appliedToTripId: true,
  beforeFet: true,
  appliedToTrip: { select: { id: true, reference: true, status: true } },
  createdAt: true,
  createdById: true,
  createdBy: ACTOR_SELECT,
  updatedAt: true,
  updatedById: true,
  updatedBy: ACTOR_SELECT,
  ...ARCHIVE_SELECT,
  ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.ClientCreditSelect;

type CreditRow = { amount: Prisma.Decimal };

@Injectable()
export class ClientCreditsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    // Both typed as a Pick and injected by forwardRef: Clients, Trips and Client
    // Credits import one another, and a class type here is evaluated when the
    // file loads (ESM), before the other file exists — the API would not start.
    @Inject(forwardRef(() => ClientsService)) private readonly clients: Pick<ClientsService, 'subjectRef'>,
    // Trips (#11)'s second pass: the trip a credit was used towards is a real
    // link now, checked by the module that owns trips.
    @Inject(forwardRef(() => TripsService))
    private readonly trips: Pick<TripsService, 'assertCreditTarget' | 'creditPricingTarget' | 'pricedRows'>,
  ) {}

  /** Owner read for already scoped trip ids. Totals are cents; no cash payment is created. */
  async appliedToTrips(tripIds: string[], excludeId?: string): Promise<Map<string, TripCredits>> {
    const totals = new Map<string, TripCredits>();
    if (!tripIds.length) return totals;
    const rows = await this.prisma.clientCredit.findMany({
      where: { appliedToTripId: { in: tripIds }, type: CreditEntryType.APPLICATION, deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { appliedToTripId: true, amount: true, beforeFet: true },
    });
    for (const row of rows) {
      const key = row.appliedToTripId!;
      const value = totals.get(key) ?? { beforeFet: 0, afterFet: 0 };
      value[row.beforeFet ? 'beforeFet' : 'afterFet'] += toCents(row.amount);
      totals.set(key, value);
    }
    return totals;
  }

  private async assertTripAmount(user: AuthenticatedUser, entry: {
    type: string; appliedToTripId?: string | null; amount: number; beforeFet?: boolean;
  }, excludeId?: string) {
    if (entry.type !== CreditEntryType.APPLICATION || !entry.appliedToTripId) return;
    const trip = await this.trips.creditPricingTarget(user, entry.appliedToTripId);
    if (trip.basePrice === null) throw new BadRequestException('Price the trip before applying credit.');
    const credits = (await this.appliedToTrips([trip.id], excludeId)).get(trip.id) ?? { beforeFet: 0, afterFet: 0 };
    credits[entry.beforeFet === false ? 'afterFet' : 'beforeFet'] += toCents(entry.amount);
    if (credits.beforeFet > toCents(trip.basePrice)) throw new BadRequestException(`Credit before FET can't exceed the charter price of TJ-${trip.reference}`);
    const figures = (await this.trips.pricedRows([trip],undefined,new Map([[trip.id,credits]])))[0].figures!;
    if (figures.amountDue < 0) throw new BadRequestException(`Credit applied can't exceed the total price of TJ-${trip.reference}`);
  }

  private async tripAudit(user: AuthenticatedUser, entry: {
    id: string; type: string; appliedToTripId: string | null; amount: { toString(): string } | number; beforeFet: boolean;
  }, action: string) {
    if (entry.type !== CreditEntryType.APPLICATION || !entry.appliedToTripId) return;
    await this.audit.record({ actorId: user.id, action: `trip.credit_${action}`, entityType: 'Trip',
      entityId: entry.appliedToTripId, metadata: { amount: Number(entry.amount), beforeFet: entry.beforeFet, creditId: entry.id } });
  }

  /**
   * A trip link is only meaningful on an APPLICATION — a credit coming *in*
   * was not "used towards" anything — and only for one of the same client's
   * trips. The link is re-checked only when it changes (AGENTS.md).
   */
  private async assertTripLink(
    user: AuthenticatedUser,
    clientId: string,
    type: string,
    tripId: string | null | undefined,
    changed: boolean,
  ): Promise<void> {
    if (!tripId) return;
    if (type !== 'APPLICATION') {
      throw new BadRequestException(
        'Only an application can be linked to a trip — a credit coming in was not used towards anything.',
      );
    }
    if (changed) await this.trips.assertCreditTarget(user, tripId, clientId);
  }

  /**
   * `amount` is a Prisma `Decimal`, which serialises as a string. The profile
   * formats it as money, so it is converted once here rather than in every
   * caller — the same treatment trip requests give `estimatedValue`.
   */
  private serialise<T extends CreditRow>(row: T) {
    return { ...row, amount: Number(row.amount) };
  }

  /**
   * Every entry point starts here.
   *
   * Two separate questions, and collapsing them is how money leaks:
   *
   * 1. **May the caller see money on account?** Clients · View and View money
   *    are both required. A missing capability answers 403.
   * 2. **May they see *this* client?** Asked of the clients module, which
   *    applies the same broker scope it applies everywhere else. Out of scope
   *    is 404, never 403 — a 403 would confirm the client exists.
   *
   */
  private async client(user: AuthenticatedUser, clientId: string) {
    if (!canDo(user.access, Module.CLIENTS, Action.VIEW)) {
      throw new ForbiddenException('Your permissions do not allow viewing clients');
    }
    if (!canDo(user.access, Module.CLIENTS, Action.VIEW_MONEY)) {
      throw new ForbiddenException('Your permissions do not allow seeing money on account');
    }
    return this.clients.subjectRef(user, clientId);
  }

  private assertMayWrite(user: AuthenticatedUser): void {
    if (!canDo(user.access, Module.CLIENTS, Action.EDIT) || !canDo(user.access, Module.CLIENTS, Action.VIEW_MONEY)) {
      throw new ForbiddenException("Your permissions do not allow changing a client's money on account");
    }
  }

  /**
   * An archived client's ledger is readable and not writable — the same split
   * `findOne` and `findLive` make everywhere else. The Archived tab links to
   * the profile, and what a closed account was owed is exactly what somebody
   * has come to check; but booking new money against a client the desk has
   * closed writes a balance nobody is watching.
   *
   * 400 rather than 404, because the caller has just read this client.
   */
  private assertClientLive(subject: { archived: boolean }): void {
    if (!subject.archived) return;
    throw new BadRequestException(
      'That client has been archived. Restore them before changing their account.',
    );
  }

  /**
   * The ledger balance, in integer cents.
   *
   * **Summed, never stored.** There is no balance column, for the same reason
   * a quote has no stored total: the day an edit moves one entry and the
   * stored figure does not follow, the record contradicts itself and nothing
   * on screen says which half is right.
   *
   * `excludeId` exists for edits — the row being changed must not count
   * towards the balance its new value is checked against, or raising an
   * application by $1 is measured against a balance that still contains the
   * old one.
   */
  private async balanceCentsFor(
    clientId: string,
    excludeId?: string,
  ): Promise<number> {
    const sums = await this.prisma.clientCredit.groupBy({
      by: ['type'],
      where: {
        clientId,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      _sum: { amount: true },
    });

    const totalFor = (type: CreditEntryType) =>
      toCents(sums.find((row) => row.type === type)?._sum.amount ?? 0);

    return (
      totalFor(CreditEntryType.CREDIT) - totalFor(CreditEntryType.APPLICATION)
    );
  }

  /**
   * Refuses a movement that would take the account below zero.
   *
   * A client cannot spend money they are not holding, so an application beyond
   * the balance is a typo — an extra zero, or the same cancellation entered
   * twice. The message names the balance, because "that is too much" without
   * saying too much *than what* sends somebody to a spreadsheet.
   */
  private assertWithinBalance(
    balanceCents: number,
    entry: { type: CreditEntryType; amount: number },
  ): void {
    const amountCents = toCents(entry.amount);
    if (!overdraws(balanceCents, { type: entry.type, amountCents })) return;

    const available = fromCents(balanceCents).toFixed(2);
    throw new BadRequestException(
      `That is more than this client has on account. Available: ${available}.`,
    );
  }

  async findAll(
    user: AuthenticatedUser,
    query: QueryClientCreditsInput,
  ): Promise<Paginated<unknown>> {
    await this.client(user, query.clientId);
    const { skip, take } = toPrismaPagination(query);

    const where: Prisma.ClientCreditWhereInput = {
      clientId: query.clientId,
      ...archiveFilter(query.archived),
      ...equalsAny(query, ['type']),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.clientCredit.findMany({
        where,
        select: CREDIT_SELECT,
        orderBy: orderByField(query.sortBy, query.sortOrder),
        skip,
        take,
      }),
      this.prisma.clientCredit.count({ where }),
    ]);

    return paginate(
      items.map((row) => this.serialise(row)),
      total,
      query.page,
      query.limit,
    );
  }

  /**
   * What the profile section shows above the ledger.
   *
   * Archived entries are excluded from every figure here: a withdrawn movement
   * is one somebody took back, and counting it would make the balance disagree
   * with the rows printed underneath it.
   */
  async summary(
    user: AuthenticatedUser,
    clientId: string,
  ): Promise<CreditSummary & { entries: number; lastMovementAt: Date | null }> {
    await this.client(user, clientId);

    const where: Prisma.ClientCreditWhereInput = { clientId, deletedAt: null };
    const [sums, entries, latest] = await this.prisma.$transaction([
      this.prisma.clientCredit.groupBy({
        by: ['type'],
        where,
        _sum: { amount: true },
      }),
      this.prisma.clientCredit.count({ where }),
      this.prisma.clientCredit.findFirst({
        where,
        orderBy: { occurredAt: 'desc' },
        select: { occurredAt: true },
      }),
    ]);

    const totalFor = (type: CreditEntryType) =>
      toCents(sums.find((row) => row.type === type)?._sum.amount ?? 0);

    return {
      ...summarise(
        totalFor(CreditEntryType.CREDIT),
        totalFor(CreditEntryType.APPLICATION),
      ),
      entries,
      lastMovementAt: latest?.occurredAt ?? null,
    };
  }

  /** Archived entries load here too, so the Archived view can link to them. */
  async findOne(user: AuthenticatedUser, id: string) {
    const { entry } = await this.load(user, id);
    return entry;
  }

  /**
   * One entry together with the client it belongs to.
   *
   * Resolving the client is what enforces the row-level rule — the entry's own
   * id says nothing about who may read it — so every caller needs both, and
   * returning the pair fetches the client once per request.
   */
  private async load(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.clientCredit.findUnique({
      where: { id },
      select: CREDIT_SELECT,
    });
    if (!row) throw new NotFoundException('That credit entry does not exist');

    const client = await this.client(user, row.clientId);
    return { entry: this.serialise(row), client };
  }

  async create(user: AuthenticatedUser, dto: CreateClientCreditInput) {
    const client = await this.client(user, dto.clientId);
    this.assertMayWrite(user);
    this.assertClientLive(client);

    const balanceCents = await this.balanceCentsFor(dto.clientId);
    this.assertWithinBalance(balanceCents, dto);
    await this.assertTripLink(user, dto.clientId, dto.type, dto.appliedToTripId, true);

    await this.assertTripAmount(user, dto);
    const entry = await this.prisma.clientCredit.create({
      data: {
        clientId: dto.clientId,
        type: dto.type,
        amount: dto.amount,
        occurredAt: dto.occurredAt,
        reason: dto.reason ?? null,
        reference: dto.reference ?? null,
        appliedToTripId: dto.appliedToTripId ?? null,
        // Meaningless without a trip: always store true there.
        beforeFet: dto.appliedToTripId ? (dto.beforeFet ?? true) : true,
        createdById: user.id,
        updatedById: user.id,
      },
      select: CREDIT_SELECT,
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client_credit.created',
      entityType: 'ClientCredit',
      entityId: entry.id,
      metadata: {
        clientId: dto.clientId,
        client: client.label,
        type: entry.type,
        amount: Number(entry.amount),
      },
    });

    await this.tripAudit(user, entry, 'applied');
    return this.serialise(entry);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateClientCreditInput,
  ) {
    const { entry: target, client } = await this.load(user, id);
    this.assertMayWrite(user);
    this.assertClientLive(client);
    if (target.deletedAt) {
      throw new BadRequestException(
        'That entry has been withdrawn. Restore it before editing.',
      );
    }

    // Measured against the ledger *without* this row, or raising an
    // application by a pound is checked against a balance that still contains
    // its old value.
    const balanceCents = await this.balanceCentsFor(target.clientId, id);
    this.assertWithinBalance(balanceCents, {
      type: dto.type ?? target.type,
      amount: dto.amount ?? target.amount,
    });
    // Turning a linked application into a CREDIT must drop the link too, so
    // the effective pair is checked — not just the fields that were sent.
    await this.assertTripLink(
      user,
      target.clientId,
      dto.type ?? target.type,
      dto.appliedToTripId === undefined ? target.appliedToTripId : dto.appliedToTripId,
      dto.appliedToTripId !== undefined && dto.appliedToTripId !== target.appliedToTripId,
    );

    const effective = { ...target, ...dto };
    effective.beforeFet = effective.appliedToTripId ? effective.beforeFet : true;
    await this.assertTripAmount(user, effective, id);
    const entry = await this.prisma.clientCredit.update({
      where: { id },
      data: { ...dto, beforeFet: effective.beforeFet, updatedById: user.id },
      select: CREDIT_SELECT,
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client_credit.updated',
      entityType: 'ClientCredit',
      entityId: id,
      metadata: {
        clientId: target.clientId,
        fields: Object.keys(dto),
        ...(dto.amount !== undefined && dto.amount !== target.amount
          ? { amount: { from: target.amount, to: dto.amount } }
          : {}),
      },
    });

    if (target.appliedToTripId !== entry.appliedToTripId) await this.tripAudit(user, target, 'withdrawn');
    await this.tripAudit(user, entry, 'changed');
    return this.serialise(entry);
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    const { entry: target, client } = await this.load(user, id);
    this.assertMayWrite(user);
    this.assertClientLive(client);
    if (target.deletedAt) {
      throw new NotFoundException('That entry has already been withdrawn');
    }

    // Refuse removing a CREDIT if funds from it were already spent on trips or
    // invoices, which would leave the client with an overdrawn negative balance.
    if (target.type === CreditEntryType.CREDIT) {
      const balanceWithoutThisEntry = await this.balanceCentsFor(target.clientId, id);
      if (balanceWithoutThisEntry < 0) {
        const deficit = fromCents(-balanceWithoutThisEntry).toFixed(2);
        throw new BadRequestException(
          `Cannot withdraw this credit: $${fromCents(toCents(target.amount)).toFixed(2)} has already been applied towards trips or invoices. Withdrawing it would leave the account overdrawn by $${deficit}.`,
        );
      }
    }

    await this.prisma.clientCredit.update({
      where: { id },
      data: { ...archiveData(user.id), updatedById: user.id },
    });

    await this.tripAudit(user, target, 'withdrawn');
    await this.audit.record({
      actorId: user.id,
      action: 'client_credit.removed',
      entityType: 'ClientCredit',
      entityId: id,
      metadata: {
        clientId: target.clientId,
        type: target.type,
        amount: target.amount,
      },
    });
  }

  /**
   * Restoring re-checks the balance, because the ledger has moved on.
   *
   * A $12,000 application withdrawn in March and restored in June lands on
   * whatever the account holds now — and if the credit behind it was spent
   * meanwhile, putting it back would overdraw the client. The check that
   * refuses it at creation has to refuse it here too, or the guard is one a
   * withdraw-and-restore walks straight around.
   */
  async restore(user: AuthenticatedUser, id: string) {
    const { entry: target, client } = await this.load(user, id);
    this.assertMayWrite(user);
    this.assertClientLive(client);
    if (!target.deletedAt) {
      throw new NotFoundException('That entry is not withdrawn');
    }

    const balanceCents = await this.balanceCentsFor(target.clientId, id);
    this.assertWithinBalance(balanceCents, target);
    await this.assertTripLink(user, target.clientId, target.type, target.appliedToTripId, true);
    await this.assertTripAmount(user, target, id);

    const entry = await this.prisma.clientCredit.update({
      where: { id },
      data: { ...restoreData(user.id), updatedById: user.id },
      select: CREDIT_SELECT,
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client_credit.restored',
      entityType: 'ClientCredit',
      entityId: id,
      metadata: { clientId: target.clientId },
    });

    await this.tripAudit(user, entry, 'restored');
    return this.serialise(entry);
  }
}
