import { describe,it,expect,vi } from 'vitest';
import { priceQuote } from '../quotes/quotes.pricing.js';
import { tripFigures,tallyTrips } from '../trips/trips.figures.js';
import { TripsService } from '../trips/trips.service.js';
import { earnOnTripCompletion } from '../commissions/commissions.completion.js';
import { CommissionsService } from '../commissions/commissions.service.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { CommissionBasis,UserRole } from '../../generated/prisma/enums.js';
const actor={id:'admin',email:'admin@example.com',role:UserRole.ADMIN,access:resolveAccess(UserRole.ADMIN,null)};
const trip={id:'trip',reference:42,basePrice:20000,operatorCost:10000,fetEnabled:false,fetRate:0,lineItems:[]};
describe('B13 pricing and commissions',()=>{
  it.each([
    [{...trip},{beforeFet:0,afterFet:0}],
    [{...trip,fetEnabled:true,fetRate:0.075},{beforeFet:50000,afterFet:12345}],
    [{...trip,basePrice:10750,fetEnabled:true,fetIncluded:true,fetRate:0.075},{beforeFet:0,afterFet:0}],
  ] as const)('zero expenses leaves every prior pricing figure identical', (row,credits)=>{
    expect(priceQuote(row,credits,{includedCents:0})).toEqual(priceQuote(row,credits));
  });
  it('included expenses reduce profit and margin, not gross profit or client amounts',()=>{
    const priced=priceQuote(trip,undefined,{includedCents:50000,excludedCents:20000});
    expect(priced).toMatchObject({grossProfit:10000,expensesIncluded:500,expensesExcluded:200,profit:9500,marginPercentage:47.5,totalPrice:20000});
    expect(priceQuote({...trip,operatorCost:null},undefined,{includedCents:50000}).profit).toBeNull();
    expect(priceQuote(trip,undefined,{includedCents:2000000}).profit).toBe(-10000);
  });
  it('tallies post-expense profit, with excluded expenses neutral',()=>{
    const first=tripFigures(trip,undefined,{includedCents:50000,excludedCents:20000});
    const second=tripFigures(trip,undefined,{includedCents:0,excludedCents:50000});
    expect(tallyTrips([first,second])).toMatchObject({profit:19500,expensesIncluded:500,expensesExcluded:700});
  });
  it('the owner threads credits and both expense maps into trip figures',async()=>{
    const credits={appliedToTrips:vi.fn(async()=>new Map([['trip',{beforeFet:10000,afterFet:0}]]))};
    const expenses={includedByTrip:vi.fn(async()=>new Map([['trip',50000]])),excludedByTrip:vi.fn(async()=>new Map([['trip',20000]]))};
    const service=new TripsService({} as never,{} as never,{} as never,{} as never,{} as never,{} as never,{} as never,undefined,credits as never,expenses as never);
    expect((await service.pricedRows([trip]))[0].figures).toMatchObject({profit:9500,expensesIncluded:500,expensesExcluded:200,creditApplied:100});
  });
  it('percent commission estimate is 1000, 950, 1000 as catering is included then excluded',async()=>{
    let included=0;
    const tripOwner={profitByTrip:vi.fn(async()=>new Map([['trip',priceQuote(trip,undefined,{includedCents:included}).profit]]))};
    const row={id:'commission',basis:CommissionBasis.PERCENT_OF_PROFIT,percentage:10,amount:null,finalAmount:null,trip:{id:'trip',reference:42,status:'BOOKED',departureDate:null,client:null},recipientType:'MANUAL',recipientName:'Agent'};
    const service=new CommissionsService({commission:{findFirst:vi.fn(async()=>row)}} as never,{} as never,tripOwner as never,{} as never);
    for(const [amount,value] of [[0,1000],[50000,950],[0,1000]]) {
      included=amount;expect(await service.findOne(actor,'commission')).toMatchObject({estimatedAmount:value,value});
    }
    expect(tripOwner.profitByTrip).toHaveBeenCalledTimes(3);
    const partner={...actor,role:UserRole.REFERRAL_AGENT,access:resolveAccess(UserRole.REFERRAL_AGENT,null)};
    const partnerView=await service.findOne(partner,'commission');
    for(const key of ['grossProfit','profit','expensesIncluded','expensesExcluded']) expect(JSON.stringify(partnerView)).not.toContain(key);
  });
  it('completion audit uses the same post-expense owner figure',async()=>{
    const tx:any={commission:{findMany:vi.fn(async()=>[{id:'c',trip,basis:'PERCENT_OF_PROFIT',percentage:10,amount:null,finalAmount:null}]),updateMany:vi.fn(async()=>({count:1}))},auditLog:{create:vi.fn()}};
    const owner=new TripsService({} as never,{} as never,{} as never,{} as never,{} as never,{} as never,{} as never,undefined,undefined,{includedByTrip:async()=>new Map([['trip',50000]]),excludedByTrip:async()=>new Map()} as never);
    await earnOnTripCompletion(tx,'trip','admin',rows=>owner.pricedRows(rows,tx));
    expect(tx.auditLog.create.mock.calls[0][0].data.metadata.amount).toBe(950);
  });
});

