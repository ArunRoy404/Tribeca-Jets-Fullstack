import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireAccess } from '../../common/decorators/access.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Action, Module } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { contentDisposition } from '../uploads/uploads.rules.js';
import { ReimbursementsService } from './reimbursements.service.js';
import { CreateReimbursementDto, UpdateReimbursementDto, QueryReimbursementsDto, ExportReimbursementsDto, ApproveReimbursementDto, ReimbursementNoteDto, PayReimbursementDto } from './reimbursements.dto.js';
@ApiTags('Reimbursements')
@Controller('reimbursements')
export class ReimbursementsController {
  constructor(private readonly service:ReimbursementsService) {}
  @Get()
  @ApiOperation({summary:'List scoped reimbursement requests'})
  list(@CurrentUser() u:AuthenticatedUser,@Query() q:QueryReimbursementsDto) {return this.service.findAll(u,q);}
  @Get('stats')
  @ApiOperation({summary:'Scoped overhead totals by payment day'})
  stats(@CurrentUser() u:AuthenticatedUser) {return this.service.stats(u);}
  @Get('export')
  @RequireAccess(Module.REIMBURSEMENTS,Action.EXPORT)
  @ApiOperation({summary:'Export reimbursement requests'})
  async export(@CurrentUser() u:AuthenticatedUser,@Query() q:ExportReimbursementsDto) {
    const f=await this.service.export(u,q,q.format);return new StreamableFile(f.body,{type:f.contentType,disposition:`attachment; filename="${f.filename}"`});
  }
  @Post()
  @RequireAccess(Module.REIMBURSEMENTS,Action.CREATE)
  @ApiOperation({summary:'Submit your own expense claim'})
  create(@CurrentUser() u:AuthenticatedUser,@Body() b:CreateReimbursementDto) {return this.service.create(u,b);}
  @Get(':id/receipt')
  @Header('X-Content-Type-Options','nosniff')
  @ApiOperation({summary:'Stream the receipt through its scoped claim'})
  async receipt(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Res({passthrough:true}) res:Response) {
    const f=await this.service.openReceipt(u,id);res.setHeader('Content-Type',f.contentType);res.setHeader('Content-Length',String(f.size));res.setHeader('Content-Disposition',contentDisposition(f));return new StreamableFile(f.stream);
  }
  @Get(':id')
  @ApiOperation({summary:'Read the request and its permanent history'})
  detail(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) {return this.service.findOne(u,id);}
  @Patch(':id')
  @RequireAccess(Module.REIMBURSEMENTS,Action.CREATE)
  @ApiOperation({summary:'Edit your open request and resubmit requested information'})
  update(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:UpdateReimbursementDto) {return this.service.update(u,id,b);}
  @Post(':id/withdraw')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.CREATE)
  @ApiOperation({summary:'Withdraw reimbursement'})
  withdraw(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) {return this.service.withdraw(u,id);}
  @Post(':id/restore')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.ARCHIVE)
  @ApiOperation({summary:'Restore reimbursement'})
  restore(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string) {return this.service.restore(u,id);}
  @Post(':id/approve')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.APPROVE)
  @ApiOperation({summary:'Approve reimbursement'})
  approve(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:ApproveReimbursementDto) {return this.service.decide(u,id,'approve',b);}
  @Post(':id/decline')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.APPROVE)
  @ApiOperation({summary:'Decline reimbursement'})
  decline(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:ReimbursementNoteDto) {return this.service.decide(u,id,'decline',b);}
  @Post(':id/request-info')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.APPROVE)
  @ApiOperation({summary:'Request-Info reimbursement'})
  request_info(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:ReimbursementNoteDto) {return this.service.decide(u,id,'request-info',b);}
  @Post(':id/reopen')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.APPROVE)
  @ApiOperation({summary:'Reopen reimbursement'})
  reopen(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:ReimbursementNoteDto) {return this.service.decide(u,id,'reopen',b);}
  @Post(':id/pay')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.PAY)
  @ApiOperation({summary:'Pay reimbursement'})
  pay(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:PayReimbursementDto) {return this.service.decide(u,id,'pay',b);}
  @Post(':id/unpay')
  @HttpCode(200)
  @RequireAccess(Module.REIMBURSEMENTS,Action.PAY)
  @ApiOperation({summary:'Unpay reimbursement'})
  unpay(@CurrentUser() u:AuthenticatedUser,@Param('id',ParseUUIDPipe) id:string,@Body() b:ReimbursementNoteDto) {return this.service.decide(u,id,'unpay',b);}
}
