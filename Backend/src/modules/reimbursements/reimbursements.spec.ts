import 'reflect-metadata';
import { Readable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import { ReimbursementsService } from './reimbursements.service.js';
import { ReimbursementsController } from './reimbursements.controller.js';
import { createReimbursementSchema, updateReimbursementSchema, approveReimbursementSchema, reimbursementNoteSchema, payReimbursementSchema, queryReimbursementsSchema } from './reimbursements.dto.js';
import { allowedActions, resolveAccess, Module, Action, Reach } from '../../common/authorization/access.js';
import { AccessGuard } from '../../common/guards/access.guard.js';
import { UserRole, ReimbursementStatus as Status, NotificationKind } from '../../generated/prisma/enums.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { ledgerTotals } from '../transactions/transactions.ledger.js';
import { MovementKind } from '../../common/money/movements.js';
import { UploadsService } from '../uploads/uploads.service.js';
const id='11111111-1111-4111-8111-111111111111';
const actor=(role:UserRole,userId:string)=>({id:userId,email:`${userId}@example.com`,role,access:resolveAccess(role,null)});
const admin=actor(UserRole.ADMIN,'admin'),agent=actor(UserRole.REFERRAL_AGENT,'agent');
const create=()=>createReimbursementSchema.parse({expenseDate:'2026-01-01',category:'CLIENT_MEETING',amount:420.05,description:'Lunch receipt',businessPurpose:'Introduction',receiptUrl:`/api/uploads/${id}`});
function setup(status:Status=Status.PENDING) {
  let row:any={id,reference:1001,agentId:'agent',agent:{id:'agent',firstName:'Sam',lastName:'Lee'},expenseDate:new Date('2026-01-01'),category:'CLIENT_MEETING',categoryOther:null,amount:420.05,description:'Lunch receipt',businessPurpose:'Introduction',receiptUploadId:id,receiptUpload:{filename:'receipt.pdf',contentType:'application/pdf',size:7,deletedAt:null},referralId:null,referral:null,status,approvedAmount:status==='APPROVED'||status==='PAID'?400:null,paidAt:status==='PAID'?new Date('2026-02-03'):null,method:null,paymentReference:null,decidedAt:null,decidedById:null,paidById:null,createdAt:new Date(),updatedAt:new Date(),createdById:'agent',updatedById:'agent',deletedAt:null,events:[]};
  const events:any[]=[];
  const db:any={reimbursement:{
    findFirst:vi.fn(async({where}:any)=>{
      if(where.AND?.some((w:any)=>w.agentId&&w.agentId!==row.agentId||w.deletedAt===null&&row.deletedAt)) return null;
      if(where.AND?.some((w:any)=>w.id?.in?.length===0)) return null;
      return {...row,events:[...events]};
    }),
    findMany:vi.fn(async()=>[row]),count:vi.fn(async()=>1),
    create:vi.fn(async({data}:any)=>{row={...row,...data};return row;}),
    updateMany:vi.fn(async({where,data}:any)=>{
      if(where.status&&row.status!==where.status||where.deletedAt===null&&row.deletedAt) return {count:0};
      row={...row,...data,updatedAt:new Date()};return {count:1};
    }),
  },reimbursementEvent:{create:vi.fn(async({data}:any)=>{const e={...data,id:String(events.length),createdAt:new Date(),createdBy:{id:data.createdById,firstName:data.createdById==='agent'?'Sam':'Desk',lastName:'User'}};events.push(e);return e;})},
  upload:{findFirst:vi.fn(async()=>({id}))},auditLog:{create:vi.fn()},user:{findMany:vi.fn(async()=>[{id:'admin',role:UserRole.ADMIN,permissions:null},{id:'broker',role:UserRole.BROKER,permissions:null},{id:'no-approval',role:UserRole.ADMIN,permissions:{REIMBURSEMENTS:['VIEW']}}])},referral:{findFirst:vi.fn(async()=>({id}))}};
  db.$transaction=vi.fn(async(fn:any)=>fn(db));
  const bytes=Buffer.from('receipt');
  const uploads={findOne:vi.fn(async()=>({contentType:'application/pdf',archived:false})),openVouched:vi.fn(async()=>({stream:Readable.from(bytes),size:bytes.length,contentType:'application/pdf',filename:'receipt.pdf'}))};
  const notifications={notify:vi.fn(async()=>({notified:1,emailed:[]}))};
  const settings={read:vi.fn(async()=>({companyTimeZone:'America/New_York'}))};
  const referrals={subjectRef:vi.fn(async()=>({id,archived:false}))};
  return {service:new ReimbursementsService(db,uploads as never,notifications as never,settings as never,referrals as never),db,uploads,referrals,notifications,events,bytes,row:()=>row,set:(data:any)=>row={...row,...data}};
}
describe('B15a permissions and scope',()=>{
  it.each([UserRole.SUPER_ADMIN,UserRole.ADMIN,UserRole.BROKER,UserRole.ASSISTANT,UserRole.ACCOUNTANT])('staff %s cannot submit',role=>expect(allowedActions(role,Module.REIMBURSEMENTS)).not.toContain(Action.CREATE));
  it.each([UserRole.BROKER,UserRole.ASSISTANT,UserRole.ACCOUNTANT])('locks %s out entirely',role=>expect(allowedActions(role,Module.REIMBURSEMENTS)).toEqual([]));
  it('agent gets only VIEW/CREATE, OWN',()=>expect(agent.access.REIMBURSEMENTS).toEqual({reach:Reach.OWN,actions:[Action.VIEW,Action.CREATE]}));
  it.each(['findOne','openReceipt'] as const)('another agent gets 404 on %s before touching bytes',async method=>{
    const s=setup();await expect(s.service[method](actor(UserRole.REFERRAL_AGENT,'other'),id)).rejects.toMatchObject({status:404});expect(s.uploads.openVouched).not.toHaveBeenCalled();
  });
  it('staff without module reach gets 404',async()=>await expect(setup().service.findOne(actor(UserRole.BROKER,'b'),id)).rejects.toMatchObject({status:404}));
  it('writes require the expected route permission and accountant reads are refused',()=>{
    const guard=new AccessGuard(new Reflector());
    const ctx=(handler:string,u:any)=>({getHandler:()=>ReimbursementsController.prototype[handler as keyof ReimbursementsController],getClass:()=>ReimbursementsController,switchToHttp:()=>({getRequest:()=>({user:u})})}) as never;
    expect(()=>guard.canActivate(ctx('approve',agent))).toThrow();
    expect(()=>guard.canActivate(ctx('create',admin))).toThrow();
    expect(()=>guard.canActivate(ctx('list',actor(UserRole.ACCOUNTANT,'accountant')))).toThrow();
    expect(guard.canActivate(ctx('create',agent))).toBe(true);
  });
});
describe('B15a submission validation',()=>{
  it('the upload owner check refuses another public uploader without changing ordinary reads',async()=>{
    const row={id,uploadedById:'other',ownerUserId:null,visibility:'PUBLIC',deletedAt:null,createdAt:new Date(),filename:'receipt.png',contentType:'image/png',kind:'document',size:7,label:null};
    const prisma={upload:{findUnique:vi.fn(async()=>row)}};
    const uploads=new UploadsService(prisma as never,{} as never,{} as never);
    await expect(uploads.findOne(agent,id)).resolves.toMatchObject({id,archived:false});
    await expect(uploads.findOne(agent,id,{own:true})).rejects.toMatchObject({status:404});
    row.uploadedById=agent.id;
    await expect(uploads.findOne(agent,id,{own:true})).resolves.toMatchObject({id,archived:false});
  });
  it('requires Other description and rejects it for other categories, third decimals, zero, missing receipt',()=>{
    const body={expenseDate:'2026-01-01',category:'OTHER',amount:10,description:'A',businessPurpose:'B',receiptUrl:`/api/uploads/${id}`};
    for(const data of [body,{...body,category:'MARKETING',categoryOther:'x'},{...body,categoryOther:'x',amount:1.005},{...body,categoryOther:'x',amount:0},{...body,categoryOther:'x',receiptUrl:undefined}]) expect(createReimbursementSchema.safeParse(data).success).toBe(false);
    expect(createReimbursementSchema.safeParse({...body,categoryOther:'x'}).success).toBe(true);
    expect(updateReimbursementSchema.safeParse({}).success).toBe(false);
  });
  it.each(['image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])('rejects %s',async type=>{
    const s=setup();s.uploads.findOne.mockResolvedValue({contentType:type,archived:false});await expect(s.service.create(agent,create())).rejects.toThrow('PDF, JPG or PNG');expect(s.db.reimbursement.create).not.toHaveBeenCalled();
  });
  it('rejects a readable public file uploaded by someone else',async()=>{
    const s=setup();s.uploads.findOne.mockRejectedValue(new Error('not yours'));await expect(s.service.create(agent,create())).rejects.toThrow('not yours');expect(s.db.reimbursement.create).not.toHaveBeenCalled();
    expect(s.uploads.findOne).toHaveBeenCalledWith(agent,id,{own:true});
  });
  it.each(['application/pdf','image/jpeg','image/png'])('accepts %s, creates one event/audit and tells only APPROVE holders',async type=>{
    const s=setup();s.uploads.findOne.mockResolvedValue({contentType:type,archived:false});await s.service.create(agent,create());
    expect(s.events).toHaveLength(1);expect(s.events[0]).toMatchObject({fromStatus:null,toStatus:'PENDING'});
    expect(s.db.auditLog.create).toHaveBeenCalledTimes(1);expect(s.db.auditLog.create.mock.calls[0][0].data.metadata).toEqual({reference:1001,amount:420.05,category:'CLIENT_MEETING'});
    expect(s.notifications.notify).toHaveBeenCalledWith(['admin'],expect.objectContaining({kind:NotificationKind.REIMBURSEMENT_SUBMITTED,link:`/dashboard/reimbursements/${id}`}));
  });
  it('rejects unreadable receipt, future date and someone else’s referral',async()=>{
    const s=setup();s.uploads.findOne.mockRejectedValueOnce(new Error('private'));await expect(s.service.create(agent,create())).rejects.toThrow('receipt');
    await expect(s.service.create(agent,{...create(),expenseDate:new Date('2099-01-01')})).rejects.toThrow('future');
    s.referrals.subjectRef.mockRejectedValue(new Error('not found'));await expect(s.service.create(agent,{...create(),referralId:id})).rejects.toThrow('your own live referrals');
    expect(s.db.reimbursement.create).not.toHaveBeenCalled();
  });
});
describe('B15a edits and history',()=>{
  it('resubmits INFO_REQUESTED with response and approver notice',async()=>{
    const s=setup(Status.INFO_REQUESTED);await s.service.update(agent,id,{description:'Itemised',response:'Here is the bill'});
    expect(s.row().status).toBe('PENDING');expect(s.events).toHaveLength(1);expect(s.events[0]).toMatchObject({fromStatus:'INFO_REQUESTED',toStatus:'PENDING',note:'Here is the bill'});
    expect(s.notifications.notify).toHaveBeenCalledWith(['admin'],expect.objectContaining({title:'RMB-1001 was updated'}));
  });
  it('unchanged receipt and referral are not revalidated on a form resend',async()=>{
    const s=setup();s.set({referralId:id});s.uploads.findOne.mockRejectedValue(new Error('archived'));
    s.referrals.subjectRef.mockRejectedValue(new Error('archived'));
    await s.service.update(agent,id,{description:'Updated',receiptUrl:`/api/uploads/${id}`,referralId:id});
    expect(s.uploads.findOne).not.toHaveBeenCalled();expect(s.referrals.subjectRef).not.toHaveBeenCalled();
  });
  it('PENDING edit needs no event unless a response was sent',async()=>{
    const s=setup();await s.service.update(agent,id,{description:'Updated'});expect(s.events).toHaveLength(0);
    await s.service.update(agent,id,{response:'Note'});expect(s.events).toHaveLength(1);expect(s.notifications.notify).not.toHaveBeenCalled();
  });
  it.each([Status.APPROVED,Status.DECLINED,Status.PAID])('cannot edit or withdraw %s',async status=>{
    const s=setup(status);await expect(s.service.update(agent,id,{amount:1})).rejects.toThrow(status);await expect(s.service.withdraw(agent,id)).rejects.toThrow(status);
  });
  it('desk cannot edit the agent’s figures',async()=>await expect(setup().service.update(admin,id,{amount:1})).rejects.toMatchObject({status:403}));
  it('withdraws by archive, retains status and events, restores on desk',async()=>{
    const s=setup();await s.service.withdraw(agent,id);expect(s.row().deletedAt).toBeInstanceOf(Date);expect(s.events[0]).toMatchObject({fromStatus:'PENDING',toStatus:'PENDING',note:'Withdrawn by the agent'});
    await expect(s.service.findOne(agent,id)).rejects.toMatchObject({status:404});await s.service.restore(admin,id);expect(s.row().deletedAt).toBe(null);expect(s.events).toHaveLength(2);
  });
  it('partner projection masks desk names and strips metadata and referral joins',async()=>{
    const s=setup();s.set({referralId:id,referral:{id,reference:2,clientId:'secret',tripId:'secret',trip:{id:'secret',reference:3}}});
    await s.service.decide(admin,id,'request-info',{note:'Bill please'});const row:any=await s.service.findOne(agent,id);
    expect(row.events[0].actor).toBe('Tribeca Jets');expect(row.events[0].note).toBe('Bill please');expect(row.referral).toEqual({id,reference:2});
    for(const key of ['createdAt','updatedAt','createdById','decidedById','decidedBy','paidById','deletedBy','agent']) expect(row).not.toHaveProperty(key);
    expect((await s.service.findOne(admin,id) as any).events[0].actor).toBe('Desk User');
  });
  it('vouches exact receipt after scope, yielding original bytes',async()=>{
    const s=setup();const f=await s.service.openReceipt(admin,id);const chunks=[];for await(const c of f.stream) chunks.push(c);expect(Buffer.concat(chunks)).toEqual(s.bytes);expect(s.uploads.openVouched).toHaveBeenCalledWith(id);
  });
  it('module never mutates existing events',()=>{
    const source=readFileSync(new URL('./reimbursements.service.ts',import.meta.url),'utf8');expect(source).not.toMatch(/reimbursementEvent\.(update|updateMany|delete|deleteMany|upsert)/);
  });
});
describe('B15a decisions and payment concurrency',()=>{
  it('rejects a lower approval without note and a higher approval',async()=>{
    const s=setup();await expect(s.service.decide(admin,id,'approve',{approvedAmount:400})).rejects.toThrow('note');await expect(s.service.decide(admin,id,'approve',{approvedAmount:500})).rejects.toThrow('exceed');expect(s.events).toHaveLength(0);
  });
  it('approves full requested amount when omitted',async()=>{
    const s=setup();await s.service.decide(admin,id,'approve',{});expect(s.row().approvedAmount).toBe(420.05);expect(s.row().decidedById).toBe('admin');expect(s.events[0].amount).toBe(420.05);
  });
  it.each(['decline','request-info','reopen','unpay'] as const)('%s needs a note',async action=>{
    expect(reimbursementNoteSchema.safeParse({note:''}).success).toBe(false);const s=setup(action==='reopen'?Status.DECLINED:action==='unpay'?Status.PAID:Status.PENDING);await expect(s.service.decide(admin,id,action,{})).rejects.toThrow('note');
  });
  it.each([['approve',Status.APPROVED],['decline',Status.PAID],['request-info',Status.INFO_REQUESTED],['reopen',Status.PENDING],['pay',Status.PENDING],['unpay',Status.APPROVED]] as const)('rejects %s from %s',async(action,status)=>{
    await expect(setup(status).service.decide(admin,id,action,{note:'why',paidAt:new Date('2026-01-01'),method:'WIRE_TRANSFER'})).rejects.toThrow(status);
  });
  it('decline, reopen, info, resubmit, lower approval, pay and unpay keep exactly one event each',async()=>{
    const s=setup();
    await s.service.decide(admin,id,'decline',{note:'Not business'});await s.service.decide(admin,id,'reopen',{note:'Correction'});
    await s.service.decide(admin,id,'request-info',{note:'Need bill'});await s.service.update(agent,id,{response:'Attached'});
    await s.service.decide(admin,id,'approve',{approvedAmount:400,note:'Personal part excluded'});
    await s.service.decide(admin,id,'pay',{paidAt:new Date('2026-02-03'),method:'WIRE_TRANSFER',paymentReference:'wire-1'});
    expect(s.events.at(-1)).toMatchObject({fromStatus:'APPROVED',toStatus:'PAID',amount:400});expect(s.row()).toMatchObject({paidById:'admin',paymentReference:'wire-1'});
    expect(s.notifications.notify.mock.calls.at(-1)).toEqual([['agent'],expect.objectContaining({kind:NotificationKind.REIMBURSEMENT_PAID,link:`/portal/expenses/${id}`})]);
    await s.service.decide(admin,id,'unpay',{note:'Wire returned'});expect(s.row()).toMatchObject({status:'APPROVED',paidAt:null,paidById:null,method:null,paymentReference:null});expect(s.events).toHaveLength(7);expect(s.db.auditLog.create).toHaveBeenCalledTimes(7);expect(s.notifications.notify).toHaveBeenCalledTimes(7);
  });
  it('competing approvers decide once and notify once',async()=>{
    const s=setup();const results=await Promise.allSettled([s.service.decide(admin,id,'approve',{}),s.service.decide(admin,id,'approve',{})]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);expect(s.events).toHaveLength(1);expect(s.notifications.notify).toHaveBeenCalledTimes(1);
    expect(s.db.reimbursement.updateMany.mock.calls[0][0].where).toMatchObject({status:'PENDING',deletedAt:null});
  });
  it('refuses missing payment details and future payment day',async()=>{
    const s=setup(Status.APPROVED);await expect(s.service.decide(admin,id,'pay',{})).rejects.toThrow('date and method');await expect(s.service.decide(admin,id,'pay',{paidAt:new Date('2099-01-01'),method:'WIRE_TRANSFER'})).rejects.toThrow('future');
    expect(payReimbursementSchema.safeParse({method:'WIRE_TRANSFER'}).success).toBe(false);expect(approveReimbursementSchema.safeParse({approvedAmount:0}).success).toBe(false);
  });
});
describe('B15a accounting boundaries',()=>{
  it('paid movements use approved amount and paidAt, with referral trip optional',async()=>{
    const s=setup(Status.PAID);s.set({referral:{trip:{id:'trip',reference:12}}});
    const f={from:new Date('2026-02-01'),to:new Date('2026-02-28'),order:'desc' as const};
    const result=await s.service.movements(admin,f,10);expect(result.rows[0]).toMatchObject({kind:'REIMBURSEMENT',direction:'OUT',date:new Date('2026-02-03'),amount:400,document:{number:'RMB-1001'},counterparty:{type:'PAYEE',id:'agent'},trip:{id:'trip',reference:12}});
    expect(s.db.reimbursement.findMany.mock.calls[0][0].where.AND).toContainEqual({deletedAt:null,status:'PAID',paidAt:{gte:f.from,lte:f.to}});
    expect(await s.service.movementTotals(admin,f)).toEqual({count:1,cents:40000,unvalued:0});
    expect(ledgerTotals({REIMBURSEMENT:{count:1,cents:40000,unvalued:0}},new Set([MovementKind.REIMBURSEMENT]))).toMatchObject({moneyOut:400,net:null});
  });
  it('Transactions never reads reimbursement source without VIEW',async()=>{
    const source={movements:vi.fn(async()=>({rows:[],total:0})),movementTotals:vi.fn(async()=>({count:0,cents:0,unvalued:0}))};
    const ledger=new TransactionsService({} as never,{} as never,{} as never,source as never);
    const user={...admin,access:{}};const q={page:1,limit:10,sortOrder:'desc' as const,sortBy:'date' as const,kind:MovementKind.REIMBURSEMENT};
    await ledger.findAll(user,q);await ledger.stats(user,{});expect(source.movements).not.toHaveBeenCalled();expect(source.movementTotals).not.toHaveBeenCalled();
    await ledger.findAll({...admin,access:{REIMBURSEMENTS:{reach:Reach.ALL,actions:[Action.VIEW]}}},q);expect(source.movements).toHaveBeenCalledTimes(1);
  });
  it('Reports uses inclusive payment days and adds overhead without changing profit or commissions',async()=>{
    const source={movementTotals:vi.fn(async()=>({count:1,cents:40000,unvalued:0}))};
    const trips={reportRows:vi.fn(async()=>[]),reportCount:vi.fn(async()=>0)};
    const receivables={collectedBetween:vi.fn(async()=>({cash:0,fet:0})),stats:vi.fn(async()=>({outstanding:0})),uninvoiced:vi.fn(async()=>0),otherInvoiced:vi.fn(async()=>0)};
    const reports=new ReportsService(trips as never,receivables as never,{stats:vi.fn(async()=>({outstanding:0}))} as never,{} as never,undefined,source as never);
    const window={from:new Date('2026-02-01'),to:new Date('2026-02-28')};
    const visible=await reports.summary({...admin,access:{REIMBURSEMENTS:{reach:Reach.ALL,actions:[Action.VIEW]}}},window);
    expect(visible.reimbursementsPaid).toBe(400);expect(source.movementTotals).toHaveBeenCalledWith(expect.anything(),{...window,order:'desc'});
    source.movementTotals.mockClear();const hidden=await reports.summary({...admin,access:{}},window);expect(hidden).not.toHaveProperty('reimbursementsPaid');expect(source.movementTotals).not.toHaveBeenCalled();expect(hidden.profit).toBe(visible.profit);expect(hidden.commissions).toBe(visible.commissions);
  });
  it('stats add cents and count only paid rows by current company month/year',async()=>{
    const s=setup();s.db.reimbursement.findMany.mockResolvedValue([{status:'PENDING',amount:0.1},{status:'PENDING',amount:0.2},{status:'INFO_REQUESTED',amount:30},{status:'APPROVED',approvedAmount:4},{status:'PAID',approvedAmount:8,paidAt:new Date()}]);
    expect(await s.service.stats(agent)).toMatchObject({pendingCount:2,pendingAmount:0.3,awaitingDecision:3,approvedUnpaid:4,paidThisMonth:8,reimbursedThisYear:8});
  });
  it('list is paginated and partner archive requests remain excluded by scope',async()=>{
    const s=setup();const result=await s.service.findAll(agent,queryReimbursementsSchema.parse({archived:'true'}));expect(result.meta).toMatchObject({total:1,page:1,limit:10});expect(s.db.reimbursement.findMany.mock.calls[0][0].where.AND).toContainEqual({agentId:'agent',deletedAt:null});
  });
});
