import 'reflect-metadata';
import { Readable } from 'node:stream';
import { describe, it, expect, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { TripExpensesService } from './trip-expenses.service.js';
import { TripExpensesController } from './trip-expenses.controller.js';
import { createExpenseSchema, updateExpenseSchema, queryExpensesSchema } from './trip-expenses.dto.js';
import { expenseTotals } from './trip-expenses.amounts.js';
import { allowedActions, resolveAccess, Module, Action } from '../../common/authorization/access.js';
import { AccessGuard } from '../../common/guards/access.guard.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { TripsService } from '../trips/trips.service.js';

const uuid='11111111-1111-4111-8111-111111111111';
const admin={id:'admin',email:'admin@example.com',role:UserRole.ADMIN,access:resolveAccess(UserRole.ADMIN,null)};
const broker={...admin,id:'broker',role:UserRole.BROKER,access:resolveAccess(UserRole.BROKER,null)};
function setup() {
  let row: any={id:'expense',tripId:uuid,category:'CATERING',description:null,amount:500,incurredOn:null,includedInProfit:true,receiptUploadId:null,receiptUpload:null,deletedAt:null,createdAt:new Date(),trip:{id:uuid,reference:42,client:{firstName:'Alex',lastName:'Client',companyName:null},assignedBroker:null}};
  const uploaded=Buffer.from('receipt photo bytes');
  const trips={visibleWhere:vi.fn((u:any)=>u.id==='broker'?{assignedBrokerId:'broker'}:{}),expenseTarget:vi.fn(async()=>({id:uuid,status:'COMPLETED'}))};
  const uploads={findOne:vi.fn(async()=>({contentType:'image/png',archived:false})),openVouched:vi.fn(async()=>({stream:Readable.from(uploaded),size:uploaded.length,contentType:'image/png',filename:'receipt.png'}))};
  const db:any={tripExpense:{
    findFirst:vi.fn(async()=>row),findMany:vi.fn(async()=>row?[row]:[]),count:vi.fn(async()=>row?1:0),
    create:vi.fn(async({data}:any)=>{row={...row,includedInProfit:true,...data};return row;}),
    update:vi.fn(async({data}:any)=>{row={...row,...data};return row;}),
    updateMany:vi.fn(async()=>({count:1})),
  },auditLog:{create:vi.fn()},$queryRaw:vi.fn()};
  db.$transaction=vi.fn(async(fn:any)=>fn(db));
  return {service:new TripExpensesService(db,trips as never,uploads as never),db,trips,uploads,uploaded,row:()=>row,setRow:(r:any)=>row=r};
}
/** The guard reads metadata off the handler itself, as the other access specs do. */
const listHandler = TripExpensesController.prototype['list'] as unknown as object;

describe('B13 expense permissions',()=>{
  it.each([UserRole.BROKER,UserRole.ASSISTANT])('APPROVE locked for %s',role=>{
    expect(allowedActions(role,Module.EXPENSES)).not.toContain(Action.APPROVE);
    expect(resolveAccess(role,null).EXPENSES?.actions).toContain(Action.CREATE);
  });
  it.each([UserRole.ACCOUNTANT,UserRole.REFERRAL_AGENT])('locks out %s',role=>{
    expect(allowedActions(role,Module.EXPENSES)).toEqual([]);
    const context={getHandler:()=>listHandler,getClass:()=>TripExpensesController,switchToHttp:()=>({getRequest:()=>({user:{role,access:resolveAccess(role,null)}})})} as unknown as ExecutionContext;
    expect(()=>new AccessGuard(new Reflector()).canActivate(context)).toThrow();
  });
  it('requires VIEW on every cost read',()=>{
    const context={getHandler:()=>listHandler,getClass:()=>TripExpensesController,switchToHttp:()=>({getRequest:()=>({user:{...broker,access:{}}})})} as unknown as ExecutionContext;
    expect(()=>new AccessGuard(new Reflector()).canActivate(context)).toThrow('Expenses');
  });
  it.each(['create','update'] as const)('refuses inclusion flag without APPROVE on %s',async operation=>{
    const {service,db}=setup();
    const result=operation==='create'?service.create(broker,{tripId:uuid,category:'CATERING',amount:500,includedInProfit:false}):service.update(broker,'expense',{includedInProfit:true});
    await expect(result).rejects.toThrow('APPROVE');expect(db.tripExpense.create).not.toHaveBeenCalled();expect(db.tripExpense.update).not.toHaveBeenCalled();
  });
});
describe('B13 validation and writes',()=>{
  it('requires Other description and whole cents',()=>{
    for(const body of [{tripId:uuid,category:'OTHER',amount:20},{tripId:uuid,category:'CATERING',amount:1.001},{tripId:uuid,category:'CATERING',amount:0}])
      expect(createExpenseSchema.safeParse(body).success).toBe(false);
    expect(createExpenseSchema.parse({tripId:uuid,category:'OTHER',description:'Transport',amount:1.01})).toMatchObject({amount:1.01});
    expect(updateExpenseSchema.safeParse({amount:1.005}).success).toBe(false);
  });
  it('defaults inclusion on create and audits no description',async()=>{
    const {service,db}=setup();
    const result=await service.create(broker,{tripId:uuid,category:'OTHER',description:'Private person',amount:12.34});
    expect(result.includedInProfit).toBe(true);
    expect(db.tripExpense.create.mock.calls[0][0].data.includedInProfit).toBeUndefined();
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({entityType:'Trip',action:'trip.expense_added',metadata:{category:'OTHER',amount:12.34}});
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain('Private person');
  });
  it('rejects missing Other description on edits, keeps description when switching away',async()=>{
    const {service,setRow,row}=setup();
    await expect(service.update(broker,'expense',{category:'OTHER'})).rejects.toMatchObject({response:{description:expect.any(String)}});
    setRow({...row(),category:'OTHER',description:'Nobu'});
    expect(await service.update(broker,'expense',{category:'CATERING'})).toMatchObject({description:'Nobu'});
  });
  it('refuses moving a row',async()=>{
    await expect(setup().service.update(broker,'expense',{tripId:'another'})).rejects.toThrow('cannot move');
  });
  it('unreachable trip is a named 400 through its owner',async()=>{
    const {service,trips,db}=setup();trips.expenseTarget.mockRejectedValue({status:400,message:'That trip does not exist'});
    await expect(service.create(broker,{tripId:uuid,category:'CATERING',amount:20})).rejects.toMatchObject({status:400});
    expect(db.tripExpense.create).not.toHaveBeenCalled();
  });
  it('Trip owner refuses cancelled creation but allows completed creation',async()=>{
    const tx:any={$queryRaw:vi.fn(),trip:{findFirst:vi.fn(async()=>({id:uuid,reference:42,status:'CANCELLED',deletedAt:null}))}};
    const trips=new TripsService(tx,{} as never,{} as never,{} as never,{} as never,{} as never,{} as never);
    await expect(trips.expenseTarget(admin,uuid,tx)).rejects.toThrow('This trip was cancelled');
    tx.trip.findFirst.mockResolvedValue({id:uuid,reference:42,status:'COMPLETED',deletedAt:null});
    expect(await trips.expenseTarget(admin,uuid,tx)).toMatchObject({status:'COMPLETED'});
  });
  it('include all restricts live trip rows and audits once',async()=>{
    const {service,db}=setup();
    await service.include(admin,{tripId:uuid,included:false});
    expect(db.tripExpense.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{tripId:uuid,deletedAt:null}}));
    expect(db.tripExpense.updateMany.mock.calls[0][0]).toMatchObject({where:{id:{in:['expense']},includedInProfit:true},data:{includedInProfit:false}});
    expect(db.auditLog.create).toHaveBeenCalledTimes(1);
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({action:'trip.expense_excluded',metadata:{count:1}});
  });
  it('rejects include IDs belonging to another trip or archived rows',async()=>{
    await expect(setup().service.include(admin,{tripId:uuid,ids:['expense','other'],included:true})).rejects.toThrow('live expenses');
  });
  it('sums decimal amounts in cents',()=>{
    expect(expenseTotals([{amount:0.1,includedInProfit:true},{amount:0.2,includedInProfit:true},{amount:1,includedInProfit:false}])).toEqual({count:3,included:0.3,excluded:1,total:1.3});
  });
  it('returns partial-success bulk results',async()=>{
    const {service}=setup();expect(await service.bulk(admin,['expense','missing'])).toMatchObject({affected:1,skipped:['missing']});
  });
});
describe('B13 scope, filters and receipts',()=>{
  it('combines trip owner scope, search and departure window in AND',async()=>{
    const {service,db,trips}=setup();
    await service.findAll(broker,queryExpensesSchema.parse({search:'TJ-42',from:'2026-11-01',to:'2026-11-30',hasReceipt:'true'}));
    const where=db.tripExpense.findMany.mock.calls[0][0].where;
    expect(trips.visibleWhere).toHaveBeenCalledWith(broker);
    expect(where.AND).toContainEqual({trip:{assignedBrokerId:'broker'}});
    expect(JSON.stringify(where)).toContain('departureDate');expect(JSON.stringify(where)).not.toContain('incurredOn');
    expect(where.AND.at(-1).OR).toContainEqual({trip:{reference:42}});
  });
  it('broker edits an expense they did not type, on a trip they reach',async()=>{
    const {service,setRow,row}=setup();setRow({...row(),createdById:'someone-else'});
    expect(await service.update(broker,'expense',{amount:450})).toMatchObject({amount:450});
  });
  it('another broker expense and receipt are 404s',async()=>{
    const {service,setRow,uploads,db}=setup();setRow(null);
    await expect(service.findOne(broker,'other')).rejects.toMatchObject({status:404});
    await expect(service.update(broker,'other',{amount:40})).rejects.toMatchObject({status:404});
    await expect(service.openReceipt(broker,'other')).rejects.toMatchObject({status:404});
    expect(db.tripExpense.findFirst.mock.calls[0][0].where.trip).toEqual({assignedBrokerId:'broker'});
    expect(uploads.openVouched).not.toHaveBeenCalled();
  });
  it('refuses unreadable receipts and non-photo/PDF uploads',async()=>{
    const {service,uploads}=setup();uploads.findOne.mockRejectedValueOnce(Error('private'));
    await expect(service.create(broker,{tripId:uuid,category:'CATERING',amount:5,receiptUrl:`/api/uploads/${uuid}`})).rejects.toThrow('That receipt does not exist');
    uploads.findOne.mockResolvedValueOnce({contentType:'application/msword',archived:false});
    await expect(service.create(broker,{tripId:uuid,category:'CATERING',amount:5,receiptUrl:`/api/uploads/${uuid}`})).rejects.toThrow('photo or PDF');
  });
  it.each([false,true])('streams exact uploaded bytes for archived=%s',async archived=>{
    const {service,row,setRow,uploaded}=setup();setRow({...row(),receiptUploadId:uuid,deletedAt:archived?new Date():null});
    const controller=new TripExpensesController(service),response={setHeader:vi.fn()};
    const file=await controller.receipt(broker,'expense',response as never),chunks:Buffer[]=[];
    for await(const chunk of file.getStream())chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(uploaded);
    expect(response.setHeader).toHaveBeenCalledWith('Content-Disposition',expect.stringContaining('inline'));
  });
});

