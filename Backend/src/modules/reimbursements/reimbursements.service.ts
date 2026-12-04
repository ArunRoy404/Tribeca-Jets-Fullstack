import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { ReimbursementStatus as Status, NotificationKind, UserStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { Action, Module, Reach, canDo, reachOf, resolveAccess } from '../../common/authorization/access.js';
import { isPartner } from '../../common/authorization/roles.js';
import { type AuthenticatedUser, paginate } from '../../common/types/api.types.js';
import { ARCHIVE_SELECT, ARCHIVE_ACTOR_SELECT, archiveData, archiveFilter, restoreData } from '../../common/database/archive.js';
import { toPrismaPagination } from '../../common/dto/pagination.dto.js';
import { orderByField, searchMatches } from '../../common/database/filters.js';
import { uploadIdFrom } from '../../common/dto/uploads.js';
import { fromCents, toCents } from '../../common/money/cents.js';
import { dayRange, MovementKind, type MovementFilter, type MovementSlice, type MovementTotals } from '../../common/money/movements.js';
import { toFile, EXPORT_CONTENT_TYPES, type Column } from '../../common/export/tabular.js';
import { companyToday } from '../../common/dates/reminders.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { ReferralsService } from '../referrals/referrals.service.js';
import type { CreateReimbursement, UpdateReimbursement, QueryReimbursements, ApproveReimbursement, PayReimbursement } from './reimbursements.dto.js';

const PERSON = { select: { id:true, firstName:true, lastName:true } } as const;
const SELECT = {
  id:true, reference:true, agentId:true, agent:PERSON, expenseDate:true, category:true, categoryOther:true,
  amount:true, description:true, businessPurpose:true, receiptUploadId:true,
  receiptUpload:{select:{filename:true,contentType:true,size:true,deletedAt:true}},
  referralId:true, referral:{select:{id:true,reference:true,clientId:true,tripId:true,trip:{select:{id:true,reference:true}}}},
  status:true, approvedAmount:true, decidedAt:true, decidedById:true, decidedBy:PERSON,
  paidAt:true, paidById:true, paidBy:PERSON, method:true, paymentReference:true,
  createdAt:true, createdById:true, updatedAt:true, updatedById:true,
  ...ARCHIVE_SELECT, ...ARCHIVE_ACTOR_SELECT,
} satisfies Prisma.ReimbursementSelect;
const DETAIL = { ...SELECT, events:{orderBy:[{createdAt:'asc'},{id:'asc'}],select:{id:true,fromStatus:true,toStatus:true,note:true,amount:true,createdAt:true,createdById:true,createdBy:PERSON}} } satisfies Prisma.ReimbursementSelect;
type Row = Prisma.ReimbursementGetPayload<{select:typeof SELECT}>;
type Detail = Prisma.ReimbursementGetPayload<{select:typeof DETAIL}>;
const name = (p:{firstName:string;lastName:string}) => `${p.firstName} ${p.lastName}`.trim();
export const categoryLabel = (s:string) => ({CLIENT_MEETING:'Client meeting',MARKETING:'Marketing',ENTERTAINMENT:'Entertainment',NETWORKING:'Networking',OTHER:'Other'})[s] ?? s;
const eventView = (e:Detail['events'][number], partner:boolean, agentId:string) => ({
  id:e.id,fromStatus:e.fromStatus,toStatus:e.toStatus,note:e.note,amount:e.amount===null?null:Number(e.amount),createdAt:e.createdAt,
  actor: partner && e.createdById !== agentId ? 'Tribeca Jets' : e.createdBy ? name(e.createdBy) : 'Tribeca Jets',
});
export function partnerView(row:Row|Detail) {
  return { id:row.id,reference:row.reference,expenseDate:row.expenseDate,category:row.category,categoryOther:row.categoryOther,
    amount:Number(row.amount),description:row.description,businessPurpose:row.businessPurpose,
    receiptUrl:`/api/uploads/${row.receiptUploadId}`,receiptFileUrl:`/api/reimbursements/${row.id}/receipt`,receiptUpload:row.receiptUpload,
    referralId:row.referralId,referral:row.referral?{id:row.referral.id,reference:row.referral.reference}:null,
    status:row.status,approvedAmount:row.approvedAmount===null?null:Number(row.approvedAmount),
    paidAt:row.paidAt,method:row.method,paymentReference:row.paymentReference,
    ...('events' in row ? {events:row.events.map(e=>eventView(e,true,row.agentId))}:{}),
  };
}
@Injectable()
export class ReimbursementsService {
  constructor(private readonly prisma:PrismaService,private readonly uploads:UploadsService,
    private readonly notifications:NotificationsService,private readonly settings:SettingsService,
    private readonly referrals:ReferralsService) {}
  private scope(user:AuthenticatedUser):Prisma.ReimbursementWhereInput {
    if(isPartner(user.role)) return {agentId:user.id,deletedAt:null};
    return reachOf(user.access,Module.REIMBURSEMENTS)===Reach.ALL ? {} : {id:{in:[]}};
  }
  private where(user:AuthenticatedUser,q:QueryReimbursements):Prisma.ReimbursementWhereInput {
    const ref=/^(?:RMB-)?(\d{1,9})$/i.exec(q.search??'')?.[1];
    return {AND:[this.scope(user),archiveFilter(q.archived),{agentId:q.agentId,status:q.status,category:q.category},
      {expenseDate:dayRange(q)},q.search?{OR:[...searchMatches(q.search,['description','agent.firstName','agent.lastName']),
        ...(ref?[{reference:Number(ref)}]:[])]}:{}]};
  }
  private view(user:AuthenticatedUser,row:Row|Detail) {
    if(isPartner(user.role)) return partnerView(row);
    return {...row,amount:Number(row.amount),approvedAmount:row.approvedAmount===null?null:Number(row.approvedAmount),
      receiptUrl:`/api/uploads/${row.receiptUploadId}`,receiptFileUrl:`/api/reimbursements/${row.id}/receipt`,
      ...('events' in row?{events:row.events.map(e=>eventView(e,false,row.agentId))}:{})};
  }
  private async row(user:AuthenticatedUser,id:string,db:Prisma.TransactionClient=this.prisma) {
    const row=await db.reimbursement.findFirst({where:{AND:[{id},this.scope(user)]},select:DETAIL});
    if(!row) throw new NotFoundException('Reimbursement not found');
    return row;
  }
  private own(user:AuthenticatedUser,row?:Row) {
    if(!isPartner(user.role)||row && row.agentId!==user.id) throw new ForbiddenException('Only the agent may edit their own claim');
  }
  private async today() {return companyToday(new Date(),(await this.settings.read()).companyTimeZone).toISOString().slice(0,10);}
  private async past(day:Date) {if(day.toISOString().slice(0,10)>await this.today()) throw new BadRequestException('The date cannot be in the future');}
  private category(category:string,other:string|null|undefined) {
    if(category==='OTHER'?!other:other!=null) throw new BadRequestException('Describe Other; omit categoryOther for other categories');
  }
  private async receipt(user:AuthenticatedUser,url:string) {
    const id=uploadIdFrom(url)!;
    const file=await this.uploads.findOne(user,id,{own:true}).catch(()=>null);
    if(!file||file.archived)
      throw new BadRequestException('That receipt does not exist or is not yours');
    if(!['application/pdf','image/jpeg','image/png'].includes(file.contentType)) throw new BadRequestException('Attach the receipt as a PDF, JPG or PNG');
    return id;
  }
  private async referral(user:AuthenticatedUser,id?:string|null) {
    if(!id) return;
    const referral=await this.referrals.subjectRef(user,id).catch(()=>null);
    if(!referral||referral.archived) throw new BadRequestException('Choose one of your own live referrals');
  }
  private audit(tx:Prisma.TransactionClient,user:AuthenticatedUser,row:Pick<Row,'id'|'reference'|'category'> & {amount:Row['amount']|number},action:string) {
    return tx.auditLog.create({data:{actorId:user.id,entityType:'Reimbursement',entityId:row.id,action:`reimbursement.${action}`,metadata:{reference:row.reference,amount:Number(row.amount),category:row.category}}});
  }
  private event(tx:Prisma.TransactionClient,user:AuthenticatedUser,row:Row,to:Status,note?:string,amount?:number,from:Status|null=row.status) {
    return tx.reimbursementEvent.create({data:{reimbursementId:row.id,fromStatus:from,toStatus:to,note,amount,createdById:user.id}});
  }
  private async submitted(user:AuthenticatedUser,row:Pick<Row,'id'|'reference'|'agent'|'category'> & {amount:Row['amount']|number},updated=false) {
    const people=await this.prisma.user.findMany({where:{deletedAt:null,status:UserStatus.ACTIVE},select:{id:true,role:true,permissions:true}});
    await this.notifications.notify(people.filter(p=>canDo(resolveAccess(p.role,p.permissions),Module.REIMBURSEMENTS,Action.APPROVE)).map(p=>p.id),{
      kind:NotificationKind.REIMBURSEMENT_SUBMITTED,title:updated?`RMB-${row.reference} was updated`:`${name(row.agent)} submitted RMB-${row.reference}`,
      body:`$${Number(row.amount).toFixed(2)}, ${categoryLabel(row.category)}`,link:`/dashboard/reimbursements/${row.id}`,actorId:user.id,
    });
  }
  async findAll(user:AuthenticatedUser,q:QueryReimbursements) {
    const where=this.where(user,q);
    const [rows,total]=await Promise.all([this.prisma.reimbursement.findMany({where,...toPrismaPagination(q),orderBy:[orderByField(q.sortBy,q.sortOrder),{id:'desc'}],select:SELECT}),this.prisma.reimbursement.count({where})]);
    return paginate(rows.map(r=>this.view(user,r)),total,q.page,q.limit);
  }
  async findOne(user:AuthenticatedUser,id:string) {return this.view(user,await this.row(user,id));}
  async create(user:AuthenticatedUser,input:CreateReimbursement) {
    this.own(user);await this.past(input.expenseDate);this.category(input.category,input.categoryOther);
    const receiptUploadId=await this.receipt(user,input.receiptUrl);await this.referral(user,input.referralId);
    const {receiptUrl:_url,...data}=input;
    const row=await this.prisma.$transaction(async tx=>{
      const row=await tx.reimbursement.create({data:{...data,receiptUploadId,agentId:user.id,createdById:user.id,updatedById:user.id},select:SELECT});
      await this.event(tx,user,row,Status.PENDING,undefined,undefined,null);await this.audit(tx,user,row,'submitted');return row;
    });
    await this.submitted(user,row);return this.findOne(user,row.id);
  }
  async update(user:AuthenticatedUser,id:string,input:UpdateReimbursement) {
    this.own(user);if(input.expenseDate) await this.past(input.expenseDate);
    const {receiptUrl,response,...data}=input;
    const row=await this.prisma.$transaction(async tx=>{
      const row=await this.row(user,id,tx);this.own(user,row);this.open(row,[Status.PENDING,Status.INFO_REQUESTED]);
      this.category(input.category??row.category,input.categoryOther===undefined?row.categoryOther:input.categoryOther);
      if(input.referralId!==undefined&&input.referralId!==row.referralId) await this.referral(user,input.referralId);
      // An unchanged filed receipt remains vouched even if its upload was archived later.
      const receiptUploadId=receiptUrl&&uploadIdFrom(receiptUrl)!==row.receiptUploadId?await this.receipt(user,receiptUrl):undefined;
      const result=await tx.reimbursement.updateMany({where:{id,status:row.status,deletedAt:null,updatedAt:row.updatedAt},data:{...data,receiptUploadId,status:Status.PENDING,updatedById:user.id}});
      this.once(result.count);
      if(row.status===Status.INFO_REQUESTED||response) await this.event(tx,user,row,Status.PENDING,response);
      await this.audit(tx,user,{...row,...data},'updated');return row;
    });
    if(row.status===Status.INFO_REQUESTED) await this.submitted(user,{...row,...data},true);
    return this.findOne(user,id);
  }
  private open(row:Row,allowed:Status[]) {
    if(row.deletedAt) throw new BadRequestException('Restore this request first');
    if(!allowed.includes(row.status)) throw new BadRequestException(`Cannot do that while the request is ${row.status}`);
  }
  private once(count:number) {if(!count) throw new BadRequestException('This request changed; reload it before deciding');}
  async decide(user:AuthenticatedUser,id:string,action:'approve'|'decline'|'request-info'|'reopen'|'pay'|'unpay',input:ApproveReimbursement & Partial<PayReimbursement>) {
    const permission=action==='pay'||action==='unpay'?Action.PAY:Action.APPROVE;
    if(!canDo(user.access,Module.REIMBURSEMENTS,permission)) throw new ForbiddenException('You cannot decide or pay this request');
    if(input.paidAt) await this.past(input.paidAt);
    const row=await this.prisma.$transaction(async tx=>{
      const row=await this.row(user,id,tx);
      const allowed:Record<typeof action,Status[]>={approve:[Status.PENDING],decline:[Status.PENDING,Status.INFO_REQUESTED],'request-info':[Status.PENDING],reopen:[Status.DECLINED],pay:[Status.APPROVED],unpay:[Status.PAID]};
      this.open(row,allowed[action]);
      const next={approve:Status.APPROVED,decline:Status.DECLINED,'request-info':Status.INFO_REQUESTED,reopen:Status.PENDING,pay:Status.PAID,unpay:Status.APPROVED}[action];
      let amount:number|undefined;
      const data:Prisma.ReimbursementUncheckedUpdateManyInput={status:next,updatedById:user.id};
      if(action==='approve') {
        amount=input.approvedAmount??Number(row.amount);
        if(toCents(amount)>toCents(row.amount)) throw new BadRequestException('Approved amount cannot exceed the requested amount');
        if(toCents(amount)<toCents(row.amount)&&!input.note?.trim()) throw new BadRequestException('Give a note when approving a lower amount');
        data.approvedAmount=amount;
      }
      if(['decline','request-info','reopen','unpay'].includes(action)&&!input.note?.trim()) throw new BadRequestException('A note is required');
      if(action==='approve'||action==='decline') {data.decidedAt=new Date();data.decidedById=user.id;}
      if(action==='reopen') {data.decidedAt=null;data.decidedById=null;data.approvedAmount=null;}
      if(action==='pay') {
        if(!input.paidAt||!input.method||row.approvedAmount===null) throw new BadRequestException('Choose a payment date and method');
        data.paidAt=input.paidAt;data.method=input.method;data.paymentReference=input.paymentReference??null;data.paidById=user.id;amount=Number(row.approvedAmount);
      }
      if(action==='unpay') {data.paidAt=null;data.method=null;data.paymentReference=null;data.paidById=null;amount=Number(row.approvedAmount);}
      const result=await tx.reimbursement.updateMany({where:{id,status:row.status,deletedAt:null,updatedAt:row.updatedAt},data});this.once(result.count);
      await this.event(tx,user,row,next,input.note,amount);await this.audit(tx,user,row,action);return row;
    });
    const paid=action==='pay';
    await this.notifications.notify([row.agentId],{kind:paid?NotificationKind.REIMBURSEMENT_PAID:NotificationKind.REIMBURSEMENT_DECIDED,
      title:`RMB-${row.reference}: ${action==='request-info'?'More information required':action==='unpay'?'Payment undone':action}`,
      body:input.note??(paid?`$${Number(row.approvedAmount).toFixed(2)} reimbursed`:undefined),link:`/portal/expenses/${id}`,actorId:user.id});
    return this.findOne(user,id);
  }
  async withdraw(user:AuthenticatedUser,id:string) {
    this.own(user);
    await this.prisma.$transaction(async tx=>{
      const row=await this.row(user,id,tx);this.open(row,[Status.PENDING,Status.INFO_REQUESTED]);
      this.once((await tx.reimbursement.updateMany({where:{id,status:row.status,deletedAt:null,updatedAt:row.updatedAt},data:{...archiveData(user.id),updatedById:user.id}})).count);
      // Withdrawal is archive, not a sixth status; retain the current status.
      await this.event(tx,user,row,row.status,'Withdrawn by the agent');await this.audit(tx,user,row,'withdrawn');
    });return {id};
  }
  async restore(user:AuthenticatedUser,id:string) {
    await this.prisma.$transaction(async tx=>{
      const row=await this.row(user,id,tx);
      if(!row.deletedAt) throw new BadRequestException('This request is already live');
      this.once((await tx.reimbursement.updateMany({where:{id,deletedAt:row.deletedAt},data:{...restoreData(user.id),updatedById:user.id}})).count);
      await this.event(tx,user,row,row.status,'Restored by the desk');await this.audit(tx,user,row,'restored');
    });return this.findOne(user,id);
  }
  async openReceipt(user:AuthenticatedUser,id:string) {
    const row=await this.row(user,id);return this.uploads.openVouched(row.receiptUploadId);
  }
  async stats(user:AuthenticatedUser) {
    const today=await this.today(),month=today.slice(0,7),year=today.slice(0,4);
    const rows=await this.prisma.reimbursement.findMany({where:{AND:[this.scope(user),{deletedAt:null}]},select:{status:true,amount:true,approvedAmount:true,paidAt:true}});
    let pendingCount=0,pending=0,awaitingDecision=0,approved=0,paidMonth=0,paidYear=0;
    for(const r of rows) {
      if(r.status===Status.PENDING) {pendingCount++;pending+=toCents(r.amount);}
      if(r.status===Status.PENDING||r.status===Status.INFO_REQUESTED) awaitingDecision++;
      if(r.status===Status.APPROVED) approved+=toCents(r.approvedAmount);
      const day=r.paidAt?.toISOString().slice(0,10);
      if(r.status===Status.PAID&&day?.startsWith(month)) paidMonth+=toCents(r.approvedAmount);
      if(r.status===Status.PAID&&day?.startsWith(year)) paidYear+=toCents(r.approvedAmount);
    }
    return {pendingCount,pendingAmount:fromCents(pending),awaitingDecision,approvedUnpaid:fromCents(approved),paidThisMonth:fromCents(paidMonth),reimbursedThisYear:fromCents(paidYear)};
  }
  private movementWhere(user:AuthenticatedUser,f:MovementFilter):Prisma.ReimbursementWhereInput {
    const ref=/^(?:RMB-)?(\d{1,9})$/i.exec(f.search??'')?.[1];
    return {AND:[this.scope(user),{deletedAt:null,status:Status.PAID,paidAt:dayRange(f)},f.tripId?{referral:{tripId:f.tripId}}:{},
      f.search?{OR:[...searchMatches(f.search,['paymentReference','agent.firstName','agent.lastName']),...(ref?[{reference:Number(ref)}]:[])]}:{}]};
  }
  async movements(user:AuthenticatedUser,f:MovementFilter,take:number):Promise<MovementSlice> {
    const where=this.movementWhere(user,f);
    const [rows,total]=await Promise.all([this.prisma.reimbursement.findMany({where,take,orderBy:[{paidAt:f.order},{createdAt:f.order},{id:f.order}],select:SELECT}),this.prisma.reimbursement.count({where})]);
    return {total,rows:rows.map(r=>({id:`REIMBURSEMENT:${r.id}`,kind:MovementKind.REIMBURSEMENT,direction:'OUT',date:r.paidAt!,amount:Number(r.approvedAmount),method:r.method,reference:r.paymentReference,document:{id:r.id,number:`RMB-${r.reference}`},counterparty:{type:'PAYEE',id:r.agentId,name:name(r.agent)},trip:r.referral?.trip??null,broker:null,createdAt:r.createdAt}))};
  }
  async movementTotals(user:AuthenticatedUser,f:MovementFilter):Promise<MovementTotals> {
    const rows=await this.prisma.reimbursement.findMany({where:this.movementWhere(user,f),select:{approvedAmount:true}});
    return {count:rows.length,cents:rows.reduce((sum,r)=>sum+toCents(r.approvedAmount),0),unvalued:0};
  }
  async export(user:AuthenticatedUser,q:QueryReimbursements,format:'csv'|'xlsx') {
    const rows=await this.prisma.reimbursement.findMany({where:this.where(user,q),orderBy:[orderByField(q.sortBy,q.sortOrder),{id:'desc'}],select:SELECT});
    const kind=format==='xlsx'?'XLSX':'CSV';
    const columns:Column<Row>[]=[{header:'Reference',value:r=>`RMB-${r.reference}`},{header:'Agent',value:r=>name(r.agent)},
      {header:'Expense date',value:r=>r.expenseDate.toISOString().slice(0,10)},{header:'Category',value:r=>categoryLabel(r.category)},
      {header:'Description',value:r=>r.description},{header:'Amount',value:r=>Number(r.amount),numberFormat:'#,##0.00'},
      {header:'Approved amount',value:r=>r.approvedAmount===null?null:Number(r.approvedAmount),numberFormat:'#,##0.00'},
      {header:'Status',value:r=>r.status},{header:'Paid on',value:r=>r.paidAt?.toISOString().slice(0,10)??null}];
    return {body:await toFile(kind,columns,rows,'Reimbursements'),contentType:EXPORT_CONTENT_TYPES[kind],filename:`reimbursements.${format}`};
  }
}
