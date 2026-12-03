import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RequireAccess, StaffOnly } from '../../common/decorators/access.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Module, Action } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { BulkIdsDto } from '../../common/dto/bulk.dto.js';
import { contentDisposition } from '../uploads/uploads.rules.js';
import { TripExpensesService } from './trip-expenses.service.js';
import { CreateExpenseDto, UpdateExpenseDto, QueryExpensesDto, ExportExpensesDto, IncludeExpensesDto } from './trip-expenses.dto.js';

/** Expenses are desk cost data, not picker data: every read needs EXPENSES · VIEW.
 * The Accountant is deliberately not allowlisted; partners are refused by StaffOnly. */
@ApiTags('Expenses & Receipts')
@StaffOnly()
@RequireAccess(Module.EXPENSES,Action.VIEW)
@Controller('trip-expenses')
export class TripExpensesController {
  constructor(private readonly expenses: TripExpensesService) {}
  @Get()
  @ApiOperation({summary:'List scoped trip expenses and receipts'})
  list(@CurrentUser() u: AuthenticatedUser,@Query() q:QueryExpensesDto) { return this.expenses.findAll(u,q); }
  @Get('stats')
  @ApiOperation({summary:'Filtered included and excluded totals, by trip departure'})
  stats(@CurrentUser() u:AuthenticatedUser,@Query() q:QueryExpensesDto) { return this.expenses.stats(u,q); }
  @Get('export')
  @RequireAccess(Module.EXPENSES,Action.EXPORT)
  @ApiOperation({summary:'Export expenses as CSV or Excel'})
  async export(@CurrentUser() u:AuthenticatedUser,@Query() q:ExportExpensesDto) {
    const file=await this.expenses.export(u,q,q.format);
    return new StreamableFile(file.body,{type:file.contentType,disposition:`attachment; filename="${file.filename}"`});
  }
  @Post()
  @RequireAccess(Module.EXPENSES,Action.CREATE)
  @ApiOperation({summary:'Add an expense, included in profit by default'})
  create(@CurrentUser() u:AuthenticatedUser,@Body() b:CreateExpenseDto) { return this.expenses.create(u,b); }
  @Post('include')
  @HttpCode(200)
  @RequireAccess(Module.EXPENSES,Action.APPROVE)
  @ApiOperation({summary:'Include or exclude selected expenses, or every live expense on a trip'})
  include(@CurrentUser() u:AuthenticatedUser,@Body() b:IncludeExpensesDto) { return this.expenses.include(u,b); }
  @Post('bulk-delete')
  @HttpCode(200)
  @RequireAccess(Module.EXPENSES,Action.ARCHIVE)
  @ApiOperation({summary:'Archive selected expenses'})
  bulkDelete(@CurrentUser() u:AuthenticatedUser,@Body() b:BulkIdsDto) { return this.expenses.bulk(u,b.ids); }
  @Post('bulk-restore')
  @HttpCode(200)
  @RequireAccess(Module.EXPENSES,Action.ARCHIVE)
  @ApiOperation({summary:'Restore selected expenses'})
  bulkRestore(@CurrentUser() u:AuthenticatedUser,@Body() b:BulkIdsDto) { return this.expenses.bulk(u,b.ids,true); }
  @Get(':id/receipt')
  @Header('X-Content-Type-Options','nosniff')
  @ApiOperation({summary:'Read receipt bytes through the scoped expense, including archived expenses'})
  async receipt(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Res({passthrough:true}) response:Response) {
    const file=await this.expenses.openReceipt(u,id);
    response.setHeader('Content-Type',file.contentType);
    response.setHeader('Content-Length',String(file.size));
    response.setHeader('Content-Disposition',contentDisposition(file));
    return new StreamableFile(file.stream);
  }
  @Get(':id')
  @ApiOperation({summary:'Read an expense, including archived rows'})
  detail(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) { return this.expenses.findOne(u,id); }
  @Patch(':id')
  @RequireAccess(Module.EXPENSES,Action.EDIT)
  @ApiOperation({summary:'Edit expense details or its receipt'})
  update(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:UpdateExpenseDto) { return this.expenses.update(u,id,b); }
  @Delete(':id')
  @HttpCode(200)
  @RequireAccess(Module.EXPENSES,Action.ARCHIVE)
  @ApiOperation({summary:'Archive an expense; retain its receipt bytes'})
  archive(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) { return this.expenses.archive(u,id); }
  @Post(':id/restore')
  @HttpCode(200)
  @RequireAccess(Module.EXPENSES,Action.ARCHIVE)
  @ApiOperation({summary:'Restore an expense'})
  restore(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) { return this.expenses.archive(u,id,true); }
}

