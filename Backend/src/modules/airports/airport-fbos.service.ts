import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AirportsService } from './airports.service.js';
import { FBO_SELECT } from './fbo.select.js';
import {
  ARCHIVE_SELECT,
  ARCHIVE_ACTOR_SELECT,
  archiveFilter,
  archiveData,
  restoreData,
} from '../../common/database/archive.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { orderByField, searchAcross } from '../../common/database/filters.js';
import {
  paginate,
  type AuthenticatedUser,
} from '../../common/types/api.types.js';
import type {
  QueryFbosInput,
  CreateFboInput,
  UpdateFboInput,
} from './dto/airport-fbo.dto.js';
const SELECT = {
  ...FBO_SELECT,
  notes: true,
  ...ARCHIVE_SELECT,
  ...ARCHIVE_ACTOR_SELECT,
  createdAt: true,
  updatedAt: true,
  createdById: true,
  updatedById: true,
};
@Injectable()
export class AirportFbosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly airports: AirportsService,
    private readonly audit: AuditService,
  ) {}
  async findAll(query: QueryFbosInput) {
    const where = {
      ...archiveFilter(query.archived),
      ...(query.airportId ? { airportId: query.airportId } : {}),
      ...searchAcross(query.search, ['name', 'city']),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.airportFbo.findMany({
        where,
        select: SELECT,
        ...toPrismaPagination(query),
        orderBy: [orderByField(query.sortBy, query.sortOrder), { id: 'desc' }],
      }),
      this.prisma.airportFbo.count({ where }),
    ]);
    return paginate(rows, total, query.page, query.limit);
  }
  async findOne(id: string) {
    const row = await this.prisma.airportFbo.findFirst({
      where: { id },
      select: SELECT,
    });
    if (!row) throw new NotFoundException('FBO not found');
    return row;
  }
  private async live(id: string, archived = false) {
    const row = await this.findOne(id);
    if (Boolean(row.deletedAt) !== archived)
      throw new NotFoundException(
        archived ? 'Archived FBO not found' : 'FBO not found',
      );
    await this.airports.usable(row.airportId, 'FBO');
    return row;
  }
  private record(
    user: AuthenticatedUser,
    row: { airportId: string; name: string },
    action: string,
  ) {
    return this.audit.record({
      actorId: user.id,
      entityType: 'Airport',
      entityId: row.airportId,
      action: `airport.fbo_${action}`,
      metadata: { name: row.name },
    });
  }
  async create(user: AuthenticatedUser, dto: CreateFboInput) {
    await this.airports.usable(dto.airportId, 'FBO');
    const row = await this.prisma.airportFbo.create({
      data: { ...dto, createdById: user.id, updatedById: user.id },
      select: SELECT,
    });
    await this.record(user, row, 'added');
    return row;
  }
  async update(user: AuthenticatedUser, id: string, dto: UpdateFboInput) {
    await this.live(id);
    const row = await this.prisma.airportFbo.update({
      where: { id },
      data: { ...dto, updatedById: user.id },
      select: SELECT,
    });
    await this.record(user, row, 'updated');
    return row;
  }
  async remove(user: AuthenticatedUser, id: string) {
    const row = await this.live(id);
    await this.prisma.airportFbo.update({
      where: { id },
      data: { ...archiveData(user.id), updatedById: user.id },
    });
    await this.record(user, row, 'archived');
  }
  async restore(user: AuthenticatedUser, id: string) {
    await this.live(id, true);
    const row = await this.prisma.airportFbo.update({
      where: { id },
      data: { ...restoreData(user.id), updatedById: user.id },
      select: SELECT,
    });
    await this.record(user, row, 'restored');
    return row;
  }
}
