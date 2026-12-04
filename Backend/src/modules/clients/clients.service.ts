import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { TripsService } from '../trips/trips.service.js';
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
import {
  ARCHIVE_ACTOR_SELECT,
  ARCHIVE_SELECT,
  archiveData,
  archiveFilter,
  restoreData,
} from '../../common/database/archive.js';
import { bulkResult, type BulkResult } from '../../common/dto/bulk.dto.js';
import {
  Action,
  Module,
  Reach,
  canDo,
  reachOf,
} from '../../common/authorization/access.js';
import {
  assertBroker,
  BROKER_ROLES,
} from '../../common/authorization/roles.js';
import { AirportsService } from '../airports/airports.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  ClientStatus,
  LeadStage,
  LeadSource,
  UserRole,
  UserStatus,
} from '../../generated/prisma/enums.js';
import type { QueryClientPassengersInput } from './dto/client-passengers.dto.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type {
  CreateClientInput,
  QueryClientsInput,
  UpdateClientInput,
} from './dto/client.dto.js';

const CLIENT_LIST_SELECT = {
  id: true,
  type: true,
  companyName: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  status: true,
  birthday: true,
  homeAirportId: true,
  /** The related row, so the table can show "KTEB" and link to the airport. */
  homeAirport: { select: { id: true, icao: true, name: true, city: true } },
  priority: true,
  followUpMethod: true,
  nextFollowUpAt: true,
  followUpNote: true,
  leadSource: true,
  leadSourceOther: true,
  referredByUserId: true,
  referredByName: true,
  referredByUser: {
    select: { id: true, firstName: true, lastName: true, role: true },
  },
  leadStage: true,
  /**
   * Notes and preferences are read as well as written. They were accepted by
   * the DTO and stored but left out of this select, which made them
   * write-only: the detail page said "No internal notes on file" about a
   * client whose notes were in the database, and the edit form — which
   * prefills from this response — reopened with them blank and posted the
   * emptied object straight back.
   */
  notes: true,
  preferences: true,
  labels: true,
  createdAt: true,
  updatedAt: true,
  assignedBrokerId: true,
  assignedBroker: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  createdById: true,
  updatedById: true,
  // The Archived tab needs who removed it and when, and the live list needs
  // `restoredAt` for the badge — same four columns as every other module.
  ...ARCHIVE_SELECT,
  ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.ClientSelect;

/**
 * The detail view: the list's columns plus the originating broker, who is only
 * ever shown on one record at a time.
 *
 * `findOne` used to use `include` instead, which returned every scalar column
 * and the two broker relations — but *not* `homeAirport`, because an `include`
 * only adds the relations it names. So the detail endpoint answered with a
 * bare `homeAirportId` while the list answered with the airport row, and the
 * client detail page rendered "—" for the home airport of every client that
 * had one. Worse, the edit form prefills from this response: it reopened with
 * the picker blank and saved that blank back. One select for both shapes is
 * what stops the two drifting again.
 */
const CLIENT_DETAIL_SELECT = {
  ...CLIENT_LIST_SELECT,
  originatingBroker: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  /**
   * #11's "Referral Source: [agent]" — read from the referral this client
   * was converted from, so correcting the agent's name corrects it here.
   */
  referrals: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      reference: true,
      agent: { select: { id: true, firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.ClientSelect;

/**
 * The Due Today / Overdue / Upcoming filter, resolved against the current
 * clock on every request.
 *
 * "Today" is the server's day boundary. That is a simplification worth naming:
 * a desk spanning time zones will disagree at the edges, and the fix is a
 * per-user timezone, which nothing else in the system carries yet.
 *
 * Module-private for now. The moment payments or quotes need the same three
 * windows this lifts into `common/database/filters.ts` and both callers move
 * with it.
 */
function followUpFilter(
  window: 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'SCHEDULED' | undefined,
): Prisma.ClientWhereInput {
  if (!window) return {};

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  switch (window) {
    case 'OVERDUE':
      return { nextFollowUpAt: { lt: startOfToday } };
    case 'TODAY':
      return { nextFollowUpAt: { gte: startOfToday, lt: startOfTomorrow } };
    case 'UPCOMING':
      return { nextFollowUpAt: { gte: startOfTomorrow } };
    case 'SCHEDULED':
      return { nextFollowUpAt: { not: null } };
  }
}

@Injectable()
export class ClientsService {
  /** System reminder read: only live clients in the bounded follow-up window. */
  async followUpsDue(from: Date, to: Date) {
    const rows = await this.prisma.client.findMany({
      where: { deletedAt: null, nextFollowUpAt: { gte: from, lte: to } },
      select: { id: true, firstName: true, lastName: true, companyName: true,
        assignedBrokerId: true, nextFollowUpAt: true, followUpNote: true },
    });
    return rows.map(({ firstName, lastName, companyName, ...row }) => ({
      ...row, name: companyName ?? `${firstName} ${lastName}`,
    }));
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    // Quotes now advances clients through this owner; defer the existing trip-reader edge.
    @Inject(forwardRef(() => TripsService))
    private readonly trips: Pick<
      TripsService,
      'activeCountByBroker' | 'latestForClient' | 'pastPassengersForClient'
    >,
    private readonly airports: AirportsService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Row-level visibility.
   *
   * Brokers see only the clients assigned to them (scope §6.2, §11). This is
   * applied in the query rather than filtered after the fact, so a broker's
   * pagination counts and totals are correct rather than merely censored.
   */
  private visibilityScope(user: AuthenticatedUser): Prisma.ClientWhereInput {
    const reach = reachOf(user.access, Module.CLIENTS);
    if (
      reach === Reach.ASSIGNED ||
      reach === Reach.OWN ||
      user.role === UserRole.BROKER
    ) {
      return { assignedBrokerId: user.id };
    }
    return {};
  }

  async findAll(
    user: AuthenticatedUser,
    query: QueryClientsInput,
  ): Promise<Paginated<unknown>> {
    const { skip, take } = toPrismaPagination(query);

    const where: Prisma.ClientWhereInput = {
      ...archiveFilter(query.archived),
      ...this.visibilityScope(user),
      ...equalsAny(query, [
        'type',
        'status',
        'leadStage',
        'leadSource',
        'priority',
        'assignedBrokerId',
      ]),
      ...(query.referredByUserId ? { referredByUserId: query.referredByUserId } : {}),
      ...(query.referred ? { AND: [{ leadSource: LeadSource.REFERRAL }, { OR: [{ referredByUserId: { not: null } }, { referredByName: { not: null } }] }] } : {}),
      ...followUpFilter(query.followUp),
      // Not an equality filter: `labels` is an array column, so this asks
      // whether the label is among them.
      ...(query.label ? { labels: { has: query.label } } : {}),
      ...searchAcross(query.search, [
        'firstName',
        'lastName',
        'companyName',
        'email',
        'phone',
      ]),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({
        where,
        select: CLIENT_LIST_SELECT,
        // `sortBy` is narrowed to CLIENT_SORTABLE_FIELDS by the DTO, so no
        // caller-supplied string can reach the ORDER BY clause.
        orderBy: orderByField(query.sortBy, query.sortOrder),
        skip,
        take,
      }),
      this.prisma.client.count({ where }),
    ]);

    return paginate(items, total, query.page, query.limit);
  }

  /**
   * The detail view, archived rows included.
   *
   * The Archived tab links to these pages, so filtering `deletedAt: null` here
   * listed a row and then 404'd it when anyone clicked through. Aircraft and
   * Operators already load an archived record and offer Restore in place of
   * Edit and Remove; this brings Clients in line.
   *
   * Writes do not go through here — they use `findLive` below, which keeps the
   * filter, so an archived client still cannot be edited or re-archived.
   */
  async findOne(user: AuthenticatedUser, id: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, ...this.visibilityScope(user) },
      select: CLIENT_DETAIL_SELECT,
    });

    // Deliberately 404 and not 403: a broker should not be able to confirm
    // that another broker's client exists by probing IDs.
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return {
      ...client,
      latestTrip: await this.trips.latestForClient(user, id),
    };
  }

  /**
   * The same scoped lookup, but only for a live row. Guards every write.
   *
   * Returns the two links `update` compares against, so it can tell a field
   * the edit form merely resent from one that is actually changing.
   */
  private async findLive(user: AuthenticatedUser, id: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, deletedAt: null, ...this.visibilityScope(user) },
      select: {
        id: true,
        assignedBrokerId: true,
        homeAirportId: true,
        leadSource: true,
        leadSourceOther: true,
        referredByUserId: true,
        referredByName: true,
      },
    });
    if (!client) {
      throw new NotFoundException('Client not found');
    }
    return client;
  }

  /** Client reach is checked before the trip owner reads any manifests. */
  async passengers(
    user: AuthenticatedUser,
    id: string,
    query: QueryClientPassengersInput,
  ) {
    await this.subjectRef(user, id);
    return this.trips.pastPassengersForClient(user, id, query);
  }

  /**
   * A scoped existence check for another module, returning only a display
   * name.
   *
   * The notes timeline hangs off a `subjectId` that no foreign key can check,
   * because a note's subject is a client today and a trip tomorrow. So the
   * check happens here instead, through the service that owns the row — which
   * is what makes "you may read this note if you may read its client" true
   * rather than merely intended: the broker scope above is applied once, and
   * notes inherit it without re-deriving it.
   *
   * Archived clients resolve, matching `findOne`: their detail page still
   * opens, and a timeline that emptied itself on archive would lose the entries
   * explaining why the record was archived. `archived` comes back with them so
   * the caller can allow the read and still refuse a write, which is the same
   * split `findOne` and `findLive` make here.
   */
  async subjectRef(
    user: AuthenticatedUser,
    id: string,
  ): Promise<{ id: string; label: string; archived: boolean }> {
    const client = await this.prisma.client.findFirst({
      where: { id, ...this.visibilityScope(user) },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        companyName: true,
        deletedAt: true,
      },
    });
    // 404 and not 403, like findOne: a 403 would confirm the client exists.
    if (!client) throw new NotFoundException('Client not found');

    return {
      id: client.id,
      label:
        client.companyName ?? `${client.firstName} ${client.lastName}`.trim(),
      archived: client.deletedAt !== null,
    };
  }

  /**
   * The client as an email recipient (Email Templates, #21): the address on
   * file and the names the merge fields use, within the caller's scope — or
   * 404, like `findOne`. `email` is null when none is on file; the caller
   * says so rather than inventing one.
   */
  async emailRecipient(user: AuthenticatedUser, id: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, ...this.visibilityScope(user) },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        companyName: true,
        email: true,
        deletedAt: true,
      },
    });
    if (!client) throw new NotFoundException('Client not found');
    const person = `${client.firstName} ${client.lastName}`.trim();
    return {
      id: client.id,
      name: client.companyName ?? person,
      firstName: client.firstName || null,
      email: client.email ?? null,
      archived: client.deletedAt !== null,
    };
  }

  /**
   * Row-level client visibility as a `where`, for a module whose rows hang
   * off a client and inherit its scope — the sent-email log shows an email
   * exactly when the caller may read its client. Mirrors
   * `TripsService.visibleWhere`.
   */
  visibleWhere(user: AuthenticatedUser): Prisma.ClientWhereInput {
    return this.visibilityScope(user);
  }

  /**
   * Live clients in the caller's scope whose follow-up falls before `before`
   * — overdue and due today, oldest first — for the dashboard's priorities
   * (#24). `take` rows and the full count, so a merged list can page exactly.
   */
  async dueFollowUps(user: AuthenticatedUser, before: Date, take: number) {
    const where: Prisma.ClientWhereInput = {
      deletedAt: null,
      ...this.visibilityScope(user),
      nextFollowUpAt: { lt: before },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({
        where,
        orderBy: [{ nextFollowUpAt: 'asc' }, { id: 'asc' }],
        take,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          companyName: true,
          nextFollowUpAt: true,
          followUpNote: true,
          followUpMethod: true,
          assignedBroker: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      }),
      this.prisma.client.count({ where }),
    ]);
    return { rows, total };
  }

  private sourceOther(
    source: LeadSource,
    description?: string | null,
  ): string | null {
    if (source !== LeadSource.OTHER) return null;
    if (!description?.trim())
      throw new BadRequestException({
        message: 'Describe the source',
        errors: { leadSourceOther: 'Describe the source' },
      });
    return description.trim();
  }

  /** Consequence of sending a quote, within the sender's transaction. Never moves backwards. */
  async advanceOnQuoteSent(
    tx: Prisma.TransactionClient,
    clientId: string,
    actorId: string,
  ): Promise<void> {
    const client = await tx.client.findFirst({
      where: { id: clientId, deletedAt: null },
      select: { status: true, leadStage: true },
    });
    const earlier: LeadStage[] = [
      LeadStage.NEW,
      LeadStage.CONTACTED,
      LeadStage.QUALIFIED,
      LeadStage.PROPOSAL,
    ];
    if (
      !client ||
      client.status !== ClientStatus.LEAD ||
      !earlier.includes(client.leadStage)
    )
      return;
    const changed = await tx.client.updateMany({
      where: {
        id: clientId,
        deletedAt: null,
        status: ClientStatus.LEAD,
        leadStage: client.leadStage,
      },
      data: { leadStage: LeadStage.QUOTED, updatedById: actorId },
    });
    if (changed.count)
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'client.stage_changed',
          entityType: 'Client',
          entityId: clientId,
          metadata: {
            from: { status: client.status, leadStage: client.leadStage },
            to: { status: client.status, leadStage: LeadStage.QUOTED },
            via: 'quote_sent',
          },
        },
      });
  }

  private async referrer(
    source: LeadSource,
    userId?: string | null,
    name?: string | null,
    previousId?: string | null,
  ) {
    if (source !== LeadSource.REFERRAL)
      return { referredByUserId: null, referredByName: null };
    if (userId && name)
      throw new BadRequestException({
        message: 'Choose a person or type a name, not both',
        errors: { referredByName: 'Choose a person or type a name, not both' },
      });
    if (userId && userId !== previousId) {
      const person = await this.prisma.user.findFirst({
        where: {
          id: userId,
          deletedAt: null,
          role: { in: [...BROKER_ROLES, UserRole.REFERRAL_AGENT] },
        },
        select: { id: true },
      });
      if (!person)
        throw new BadRequestException({
          message: "That person can't be a referrer",
          errors: { referredByUserId: "That person can't be a referrer" },
        });
    }
    return { referredByUserId: userId ?? null, referredByName: name || null };
  }

  async create(user: AuthenticatedUser, input: CreateClientInput) {
    const referrer = await this.referrer(
      input.leadSource,
      input.referredByUserId,
      input.referredByName,
    );
    const leadSourceOther = this.sourceOther(
      input.leadSource,
      input.leadSourceOther,
    );
    if (input.homeAirportId) {
      await this.airports.usable(input.homeAirportId, 'home airport');
    }

    // A broker may only create clients owned by themselves.
    const assignedBrokerId =
      user.role === UserRole.BROKER
        ? user.id
        : (input.assignedBrokerId ?? null);

    await assertBroker(this.prisma, input.assignedBrokerId);

    const settings = await this.settings.read();
    const leadStage =
      input.leadStage ?? settings.defaultLeadStage ?? LeadStage.NEW;
    const nextFollowUpAt =
      input.nextFollowUpAt !== undefined
        ? input.nextFollowUpAt
        : input.status === ClientStatus.LEAD && settings.followUpIntervalDays
          ? new Date(Date.now() + settings.followUpIntervalDays * 86_400_000)
          : null;

    const { preferences, nextFollowUpAt: _, ...fields } = input;

    const client = await this.prisma.client.create({
      data: {
        ...fields,
        leadSourceOther,
        ...referrer,
        leadStage,
        nextFollowUpAt,
        assignedBrokerId,
        // Attribution defaults to the creator and never changes afterwards.
        originatingBrokerId: input.originatingBrokerId ?? assignedBrokerId,
        preferences: preferences as Prisma.InputJsonValue,
        // Audit columns, set from the session rather than the payload. Kept
        // distinct from assignedBroker: an admin can create a client for
        // someone else, and reassigning it later must not rewrite who entered
        // the record.
        createdById: user.id,
        updatedById: user.id,
      },
      select: CLIENT_LIST_SELECT,
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client.created',
      entityType: 'Client',
      entityId: client.id,
      metadata: { name: `${client.firstName} ${client.lastName}` },
    });

    return client;
  }

  async update(user: AuthenticatedUser, id: string, input: UpdateClientInput) {
    // Reuses the scoped read, so an out-of-scope id 404s before any write.
    const current = await this.findLive(user, id);
    const referrerTouched =
      input.leadSource !== undefined ||
      input.referredByUserId !== undefined ||
      input.referredByName !== undefined;
    const referrer = referrerTouched
      ? await this.referrer(
          input.leadSource ?? current.leadSource,
          input.referredByUserId === undefined
            ? current.referredByUserId
            : input.referredByUserId,
          input.referredByName === undefined
            ? current.referredByName
            : input.referredByName,
          current.referredByUserId,
        )
      : {};
    const sourceTouched =
      input.leadSource !== undefined || input.leadSourceOther !== undefined;
    const leadSourceOther = sourceTouched
      ? this.sourceOther(
          input.leadSource ?? current.leadSource,
          input.leadSourceOther === undefined
            ? current.leadSourceOther
            : input.leadSourceOther,
        )
      : undefined;

    // Only a link that is actually changing is checked. The edit form resends
    // every field, so checking unconditionally meant a client whose home
    // airport was archived later could not be edited at all.
    if (
      input.homeAirportId !== undefined &&
      input.homeAirportId !== null &&
      input.homeAirportId !== current.homeAirportId
    ) {
      await this.airports.usable(input.homeAirportId, 'home airport');
    }

    // Reassigning a client is for a role that holds the whole book; a broker
    // must not hand their own client to someone else or claim another's.
    //
    // Compared against the stored value, not merely present: the edit form
    // resends the broker it already has, and treating that as a reassignment
    // refused every edit a broker made to their own client.
    const reassigning = input.assignedBrokerId !== undefined && input.assignedBrokerId !== current.assignedBrokerId;

    // `preferences` is split out of the spread: leaving a structured object in
    // there makes Prisma's checked/unchecked input union unresolvable.
    const { preferences, assignedBrokerId: _assignedBrokerId, ...fields } = input;

    const write = async (tx: Prisma.TransactionClient) => {
      if (reassigning) await this.assignBroker(user, id, input.assignedBrokerId!, tx);
      return tx.client.update({
        where: { id },
        data: {
          ...fields,
          ...(sourceTouched ? { leadSourceOther } : {}),
          ...referrer,
          updatedById: user.id,
          ...(preferences
            ? { preferences: preferences as Prisma.InputJsonValue }
            : {}),
        },
        select: CLIENT_LIST_SELECT,
      });
    };
    const client = reassigning ? await this.prisma.$transaction(write) : await write(this.prisma);

    await this.audit.record({
      actorId: user.id,
      action: 'client.updated',
      entityType: 'Client',
      entityId: id,
      metadata: { fields: Object.keys(input) },
    });

    return client;
  }

  /** Shared assignment path; transfers supply their own transaction. */
  async assignBroker(user: AuthenticatedUser, id: string, brokerId: string | null, tx?: Prisma.TransactionClient) {
    if (!canDo(user.access, Module.CLIENTS, Action.ASSIGN) && !canDo(user.access, Module.LEADS_AGENTS, Action.ASSIGN))
      throw new ForbiddenException('Reassigning a client needs Clients · Assign');
    const write = async (db: Prisma.TransactionClient) => {
      const current = await db.client.findFirst({ where: { id, deletedAt: null, ...this.visibilityScope(user) }, select: { assignedBrokerId: true } });
      if (!current) throw new BadRequestException('That client does not exist or is outside your reach');
      await assertBroker(db, brokerId);
      if (current.assignedBrokerId === brokerId) return;
      await db.client.update({ where: { id }, data: { assignedBrokerId: brokerId, updatedById: user.id } });
      await db.auditLog.create({ data: { actorId: user.id, action: 'client.reassigned', entityType: 'Client', entityId: id,
        metadata: { from: current.assignedBrokerId, to: brokerId } } });
    };
    if (tx) await write(tx);
    else await this.prisma.$transaction(write);
  }

  /**
   * Soft delete. Historical business data is never destroyed (scope §6.19,
   * and Ari's explicit requirement that losing history is unacceptable).
   */
  /**
   * Brings an archived client back, exactly as it was.
   *
   * Scoped like every other client read: a broker may only restore a client
   * that was theirs, and anything outside their scope is a 404 rather than a
   * 403, so an id cannot be used to probe for records.
   */
  async restore(user: AuthenticatedUser, id: string) {
    // Symmetry: whoever may archive may un-archive, nobody else.
    this.assertMayArchive(user);
    const target = await this.prisma.client.findFirst({
      where: { id, deletedAt: { not: null }, ...this.visibilityScope(user) },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!target) throw new NotFoundException('Archived client not found');

    const client = await this.prisma.client.update({
      where: { id },
      data: { ...restoreData(user.id), updatedById: user.id },
      select: CLIENT_LIST_SELECT,
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client.restored',
      entityType: 'Client',
      entityId: id,
      metadata: { name: `${target.firstName} ${target.lastName}`.trim() },
    });

    return client;
  }

  /**
   * Archiving a client is an administrator's call, not a broker's.
   *
   * This preserves the rule the controller used to spell out as an ad-hoc
   * `@Roles(SUPER_ADMIN, ADMIN)` list, but expresses it through the permission
   * matrix instead — a broker holds MANAGE_CLIENTS at ASSIGNED scope, which is
   * enough to create and edit their own book but not to remove from it. A
   * broker losing a client should reassign it, not erase it from the list.
   */
  private assertMayArchive(user: AuthenticatedUser): void {
    if (
      !canDo(user.access, Module.CLIENTS, Action.ARCHIVE) &&
      !canDo(user.access, Module.LEADS_AGENTS, Action.ARCHIVE)
    ) {
      throw new ForbiddenException(
        'Only administrators can remove a client. Reassign it instead.',
      );
    }
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    this.assertMayArchive(user);
    await this.findLive(user, id);

    await this.prisma.client.update({
      where: { id },
      data: { ...archiveData(user.id), updatedById: user.id },
    });

    await this.audit.record({
      actorId: user.id,
      action: 'client.deleted',
      entityType: 'Client',
      entityId: id,
    });
  }

  /**
   * The Agents roster: every broker, with the lead numbers behind them.
   *
   * "Agents" on that screen means the desk's own brokers, not travel agents —
   * travel agents are Clients of type TRAVEL_AGENT and live in the client
   * directory. The roster is therefore a *view over Users*, not a table of its
   * own, which is why there is no create form: staff are invited through Users
   * & Roles, where the permission matrix and the suspend rules already live.
   *
   * Aggregated in three grouped queries rather than one per broker, so the
   * roster costs the same whether the desk has four brokers or forty.
   */
  async brokerPerformance(user: AuthenticatedUser) {
    const scope = this.visibilityScope(user);

    const brokers = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        status: UserStatus.ACTIVE,
        role: { in: BROKER_ROLES },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        avatarKey: true,
        maxActiveLeads: true,
        defaultFollowUpMethod: true,
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    const live: Prisma.ClientWhereInput = { deletedAt: null, ...scope };
    const now = new Date();

    const [leadRows, wonRows, followUpRows] = await this.prisma.$transaction([
      this.prisma.client.groupBy({
        by: ['assignedBrokerId'],
        where: { ...live, status: ClientStatus.LEAD },
        _count: { _all: true },
      }),
      this.prisma.client.groupBy({
        by: ['assignedBrokerId'],
        where: { ...live, leadStage: LeadStage.WON },
        _count: { _all: true },
      }),
      this.prisma.client.groupBy({
        by: ['assignedBrokerId'],
        where: { ...live, nextFollowUpAt: { lte: now } },
        _count: { _all: true },
      }),
    ]);

    const countsFor = (
      rows: { assignedBrokerId: string | null; _count: { _all: number } }[],
    ) =>
      new Map(
        rows
          .filter((row) => row.assignedBrokerId !== null)
          .map((row) => [row.assignedBrokerId as string, row._count._all]),
      );

    const activeLeads = countsFor(leadRows);
    const convertedLeads = countsFor(wonRows);
    const followUpsDue = countsFor(followUpRows);
    const activeTrips = await this.trips.activeCountByBroker(
      brokers.map((broker) => broker.id),
    );

    return brokers.map((broker) => {
      const active = activeLeads.get(broker.id) ?? 0;
      const converted = convertedLeads.get(broker.id) ?? 0;
      const handled = active + converted;

      return {
        ...broker,
        activeLeads: active,
        convertedLeads: converted,
        followUpsDue: followUpsDue.get(broker.id) ?? 0,
        /**
         * Null, not 0%, when a broker has handled nothing yet. A new broker
         * showing "0% conversion" is a wrong answer that follows them around;
         * an em dash says the truth, which is that there is nothing to
         * measure. Whole percent — 66.7% invites comparisons the sample size
         * cannot support.
         */
        conversionRate:
          handled === 0 ? null : Math.round((converted / handled) * 100),
        /**
         * Load against the broker's own cap. Null when no cap is set rather
         * than inventing one: "Medium" measured against a number nobody chose
         * is an opinion dressed as a metric.
         */
        capacityUsed:
          broker.maxActiveLeads && broker.maxActiveLeads > 0
            ? Math.round((active / broker.maxActiveLeads) * 100)
            : null,
        // Trips (#11)'s second pass: live trips not yet completed or
        // cancelled. Zero is a real answer now — the broker genuinely has
        // none on the board.
        activeTrips: activeTrips.get(broker.id) ?? 0,
      };
    });
  }

  /**
   * The four tiles above the clients table.
   *
   * Scoped like the list, so a broker's tiles count their own book rather than
   * the company's — a broker seeing "16 clients" over a table of 4 is a leak of
   * exactly the kind §11 forbids.
   */
  async stats(user: AuthenticatedUser) {
    const base: Prisma.ClientWhereInput = {
      deletedAt: null,
      ...this.visibilityScope(user),
    };

    const startOfTomorrow = new Date();
    startOfTomorrow.setHours(0, 0, 0, 0);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    const startOfYear = new Date(new Date().getFullYear(), 0, 1);

    const [total, active, vip, leads, followUpsDue, addedThisYear] =
      await this.prisma.$transaction([
        this.prisma.client.count({ where: base }),
        this.prisma.client.count({
          where: { ...base, status: ClientStatus.ACTIVE },
        }),
        this.prisma.client.count({
          where: { ...base, status: ClientStatus.VIP },
        }),
        // The Leads screen's own total. Counted here rather than by the leads
        // tile calling the list endpoint for a `meta.total` it would throw
        // away — and it keeps the whole stats row on one round trip.
        this.prisma.client.count({
          where: { ...base, status: ClientStatus.LEAD },
        }),
        // Overdue and due-today together: both are "deal with this now".
        this.prisma.client.count({
          where: { ...base, nextFollowUpAt: { lt: startOfTomorrow } },
        }),
        this.prisma.client.count({
          where: { ...base, createdAt: { gte: startOfYear } },
        }),
      ]);

    return {
      total,
      active,
      vip,
      leads,
      activeAndVip: active + vip,
      followUpsDue,
      addedThisYear,
      year: startOfYear.getFullYear(),
    };
  }

  /**
   * Removes several clients at once, for the table's checkbox column.
   *
   * Scoped read first, so a broker cannot clear rows outside their book by
   * posting ids, and so the audit entry can name what actually went.
   */
  async removeMany(
    user: AuthenticatedUser,
    ids: string[],
  ): Promise<BulkResult> {
    this.assertMayArchive(user);

    const targets = await this.prisma.client.findMany({
      where: {
        id: { in: ids },
        deletedAt: null,
        ...this.visibilityScope(user),
      },
      select: { id: true, firstName: true, lastName: true },
    });

    if (targets.length > 0) {
      await this.prisma.client.updateMany({
        where: { id: { in: targets.map((row) => row.id) } },
        data: { ...archiveData(user.id), updatedById: user.id },
      });

      await this.audit.record({
        actorId: user.id,
        action: 'client.removed_bulk',
        entityType: 'Client',
        entityId: null,
        metadata: {
          count: targets.length,
          clients: targets.map((row) => ({
            id: row.id,
            name: `${row.firstName} ${row.lastName}`,
          })),
        },
      });
    }

    return bulkResult(
      ids,
      targets.map((row) => row.id),
    );
  }

  /**
   * Brings several archived clients back at once. Mirrors `removeMany`.
   *
   * The scope filter is deliberately applied here too: a broker restoring
   * rows must only reach their own.
   */
  async restoreMany(
    user: AuthenticatedUser,
    ids: string[],
  ): Promise<BulkResult> {
    this.assertMayArchive(user);

    const targets = await this.prisma.client.findMany({
      where: {
        id: { in: ids },
        deletedAt: { not: null },
        ...this.visibilityScope(user),
      },
      select: { id: true, firstName: true, lastName: true },
    });

    if (targets.length > 0) {
      await this.prisma.client.updateMany({
        where: { id: { in: targets.map((row) => row.id) } },
        data: { ...restoreData(user.id), updatedById: user.id },
      });

      await this.audit.record({
        actorId: user.id,
        action: 'client.restored_bulk',
        entityType: 'Client',
        entityId: null,
        metadata: {
          count: targets.length,
          clients: targets.map((row) => ({
            id: row.id,
            name: `${row.firstName} ${row.lastName}`,
          })),
        },
      });
    }

    return bulkResult(
      ids,
      targets.map((row) => row.id),
    );
  }
}
