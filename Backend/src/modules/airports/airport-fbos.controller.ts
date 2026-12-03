import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import {
  RequireAccess,
  StaffOnly,
} from '../../common/decorators/access.decorator.js';
import { Module, Action } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { AirportFbosService } from './airport-fbos.service.js';
import {
  QueryFbosDto,
  CreateFboDto,
  UpdateFboDto,
} from './dto/airport-fbo.dto.js';
@ApiTags('Airport FBOs')
@StaffOnly()
@Controller('airport-fbos')
export class AirportFbosController {
  constructor(private readonly fbos: AirportFbosService) {}
  @Get()
  @ApiOperation({
    summary: 'List airport FBOs',
    description:
      'Session-only staff read. Search name and city; filter airportId and archived; newest first.',
  })
  findAll(@Query() query: QueryFbosDto) {
    return this.fbos.findAll(query);
  }
  @Get(':id')
  @ApiOperation({ summary: 'Read an FBO, including archived rows' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.fbos.findOne(id);
  }
  @Post()
  @RequireAccess(Module.AIRPORTS, Action.EDIT)
  @ApiOperation({ summary: 'Add an airport FBO' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateFboDto) {
    return this.fbos.create(user, dto);
  }
  @Patch(':id')
  @RequireAccess(Module.AIRPORTS, Action.EDIT)
  @ApiOperation({ summary: 'Edit an airport FBO' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFboDto,
  ) {
    return this.fbos.update(user, id, dto);
  }
  @Delete(':id')
  @HttpCode(204)
  @RequireAccess(Module.AIRPORTS, Action.EDIT)
  @ApiOperation({ summary: 'Archive an airport FBO' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fbos.remove(user, id);
  }
  @Post(':id/restore')
  @HttpCode(200)
  @RequireAccess(Module.AIRPORTS, Action.EDIT)
  @ApiOperation({ summary: 'Restore an airport FBO' })
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fbos.restore(user, id);
  }
}
