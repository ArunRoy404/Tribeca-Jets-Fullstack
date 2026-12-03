import {
  Body,
  StreamableFile,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  HttpCode,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  OpenToAccountant,
  RequireAccess,
} from '../../common/decorators/access.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Module, Action } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import type { ReportSelection } from './fet.dto.js';
import { FetService } from './fet.service.js';
import {
  GenerateReportDto,
  ReportFileDto,
  QueryFetDto,
  QueryIrsDto,
  CorrectEntryDto,
  ReportEntryDto,
  AdjustmentDto,
  IrsPaymentDto,
} from './fet.dto.js';

@ApiTags('FET Accounting')
@OpenToAccountant()
@RequireAccess(Module.FET, Action.VIEW)
@Controller('fet')
export class FetController {
  constructor(private readonly fet: FetService) {}
  @Get('report-defaults')
  defaults() {
    return this.fet.reportDefaults();
  }
  @Post('reports')
  @RequireAccess(Module.FET, Action.EXPORT)
  generate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() input: GenerateReportDto,
  ) {
    return this.fet.generate(actor, input as ReportSelection);
  }
  @Get('reports')
  reports(@Query() query: QueryIrsDto) {
    return this.fet.reports(query);
  }
  @Get('reports/:id/file')
  @RequireAccess(Module.FET, Action.EXPORT)
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReportFileDto,
  ) {
    const file = await this.fet.reportFile(id, query.format);
    return new StreamableFile(file.body, {
      type: file.contentType,
      disposition: `attachment; filename="${file.filename}"`,
    });
  }
  @Get('reports/:id')
  reportDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.fet.reportDetail(id);
  }
  @Delete('reports/:id')
  @HttpCode(200)
  @RequireAccess(Module.FET, Action.EXPORT)
  archiveReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fet.archiveReport(actor, id);
  }
  @Post('reports/:id/restore')
  @HttpCode(200)
  @RequireAccess(Module.FET, Action.EXPORT)
  restoreReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fet.archiveReport(actor, id, true);
  }

  @Get('entries')
  @ApiOperation({
    summary: 'List FET entries',
    description:
      'FET-only ledger. Client and broker names and filters require Clients · View.',
  })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: QueryFetDto) {
    return this.fet.findAll(user, query);
  }
  @Get('summary')
  @ApiOperation({ summary: 'FET totals by payment month or quarter' })
  summary(@CurrentUser() user: AuthenticatedUser, @Query() query: QueryFetDto) {
    return this.fet.summary(user, query);
  }
  @Get('entries/:id')
  @ApiOperation({ summary: 'Read a FET entry and its corrections' })
  detail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fet.findOne(user, id);
  }
  @Patch('entries/:id')
  @RequireAccess(Module.FET, Action.EDIT)
  @ApiOperation({
    summary: 'Correct notes or exemption on an unreported entry',
  })
  correct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CorrectEntryDto,
  ) {
    return this.fet.correct(user, id, input);
  }
  @Post('entries/:id/reported')
  @HttpCode(200)
  @RequireAccess(Module.FET, Action.EDIT)
  @ApiOperation({ summary: 'Mark reported outside the system; sends no email' })
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReportEntryDto,
  ) {
    return this.fet.report(user, id, input.note);
  }
  @Post('entries/:id/adjustments')
  @RequireAccess(Module.FET, Action.EDIT)
  @ApiOperation({ summary: 'Add a correction to a frozen reported snapshot' })
  adjust(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AdjustmentDto,
  ) {
    return this.fet.adjust(user, id, input);
  }
  @Post('irs-payments')
  @RequireAccess(Module.FET, Action.PAY)
  @ApiOperation({
    summary: 'Mark selected entries paid to IRS',
    description:
      'Reported or unreported entries accepted. The actual paid amount is independent of the entries total.',
  })
  pay(@CurrentUser() user: AuthenticatedUser, @Body() input: IrsPaymentDto) {
    return this.fet.pay(user, input);
  }
  @Get('irs-payments/:id')
  @ApiOperation({ summary: 'Read an IRS payment and its amount difference' })
  irs(@Param('id', ParseUUIDPipe) id: string) {
    return this.fet.irsPayment(id);
  }
  @Get('irs-payments')
  @ApiOperation({
    summary: 'List live or archived IRS payments',
    description:
      'Paginated IRS payment history, newest first. Use archived=true for restore.',
  })
  irsList(@Query() query: QueryIrsDto) {
    return this.fet.irsPayments(query);
  }
  @Delete('irs-payments/:id')
  @HttpCode(200)
  @RequireAccess(Module.FET, Action.PAY)
  @ApiOperation({ summary: 'Archive an IRS payment and unlink its entries' })
  archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fet.archiveIrs(user, id);
  }
  @Post('irs-payments/:id/restore')
  @HttpCode(200)
  @RequireAccess(Module.FET, Action.PAY)
  @ApiOperation({ summary: 'Restore an IRS payment and relink its entries' })
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fet.archiveIrs(user, id, true);
  }
}
