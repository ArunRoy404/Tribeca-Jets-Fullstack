import { describe,it,expect,vi } from 'vitest';
import ExcelJS from 'exceljs';
import { ReportsService } from '../reports/reports.service.js';
import { ReceivablesService } from '../receivables/receivables.service.js';
import { ItinerariesService } from '../itineraries/itineraries.service.js';
import { priceQuote } from '../quotes/quotes.pricing.js';
import { resolveAccess, Module } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
import * as pdf from '../../common/pdf/pdf.templates.js';

vi.mock('../../common/pdf/pdf.templates.js',async importOriginal=>({
  ...await importOriginal<typeof pdf>(),
  renderInvoicePdf:vi.fn(async()=>Buffer.from('%PDF invoice')),
  renderItineraryPdf:vi.fn(async()=>Buffer.from('%PDF itinerary')),
  renderOperationsReportPdf:vi.fn(async()=>Buffer.from('%PDF report')),
}));
const user={id:'admin',email:'admin@example.com',role:UserRole.ADMIN,access:resolveAccess(UserRole.ADMIN,null)};
const window={from:new Date('2026-11-01'),to:new Date('2026-11-30')};
function setup() {
 const trip={id:'trip',reference:42,departureDate:new Date('2026-11-12'),status:'COMPLETED',client:{id:'client',firstName:'Alex',lastName:'Client',companyName:null},assignedBroker:null,route:null,aircraft:null,operator:null,aircraftDescription:null,
   figures:priceQuote({basePrice:20000,operatorCost:10000,fetEnabled:false,fetRate:0,lineItems:[]},undefined,{includedCents:50000,excludedCents:20000})};
 const trips={reportRows:vi.fn(async()=>[trip]),reportCount:vi.fn(async()=>1)};
 const receivables={otherInvoiced:vi.fn(async()=>0),collectedBetween:vi.fn(async()=>({cash:0,fet:0,paymentCount:0})),stats:vi.fn(async()=>({outstanding:0})),uninvoiced:vi.fn(async()=>0)};
 const expenses={categoriesForTrips:vi.fn(async()=>({count:2,included:500,excluded:200,total:700,categories:[{category:'CATERING',label:'Catering',count:2,included:500,excluded:200,total:700}]}))};
 const settings={read:vi.fn(async()=>({companyName:'Example Air'})),documentBranding:vi.fn(async()=>({companyName:'Example Air',showLogo:false}))};
 const service=new ReportsService(trips as never,receivables as never,{stats:vi.fn(async()=>({outstanding:0}))} as never,settings as never,expenses as never,{movementTotals:vi.fn(async()=>({count:0,cents:0,unvalued:0}))} as never);
 return {service,trips,expenses,settings};
}
describe('B13 expenses in Reports',()=>{
 it('uses departure-scoped trip IDs, includes categories and post-expense profit',async()=>{
  const {service,trips,expenses}=setup();const result=await service.summary(user,window);
  expect(trips.reportRows).toHaveBeenCalledWith(user,{from:new Date('2026-11-01'),to:new Date('2026-12-01')});
  expect(expenses.categoriesForTrips).toHaveBeenCalledWith(['trip']);
  expect(result).toMatchObject({profit:9500,expensesIncluded:500,expensesExcluded:200,expensesByCategory:[{category:'CATERING',count:2,total:700}]});
 });
 it('keeps broker/client/route ranking profit after included expenses',async()=>{
  const {service}=setup();
  const result=await service.clients(user,{...window,page:1,limit:10});
  expect(result.items[0]).toMatchObject({profit:9500});
 });
 it('hides every expense field and never calls its owner without VIEW',async()=>{
  const {service,expenses}=setup();const access={...user.access};delete access[Module.EXPENSES];const limited={...user,access};
  expect(await service.summary(limited,window)).toMatchObject({expensesIncluded:null,expensesExcluded:null,expensesByCategory:null});
  const csv=await service.export(limited,{...window,format:'CSV'});
  expect(csv.body.toString()).not.toContain('Expenses included');expect(csv.body.toString()).not.toContain('Expenses by category');
  const xlsx=await service.export(limited,{...window,format:'XLSX'}),book=new ExcelJS.Workbook();await book.xlsx.load(xlsx.body as never);
  expect(book.worksheets.map(s=>s.name)).toEqual(['Operations']);expect(expenses.categoriesForTrips).not.toHaveBeenCalled();
 });
 it('adds a category CSV block and a numeric Excel sheet',async()=>{
  const {service}=setup();const csv=await service.export(user,{...window,format:'CSV'});
  expect(csv.body.toString()).toContain('Profit (after expenses)');expect(csv.body.toString()).toContain('Expenses by category');expect(csv.body.toString()).toContain('Catering,2,500,200,700');
  const xlsx=await service.export(user,{...window,format:'XLSX'}),book=new ExcelJS.Workbook();await book.xlsx.load(xlsx.body as never);
  expect(book.getWorksheet('Expenses by category')!.getCell('C2').value).toBe(500);
 });
 it('includes expenses only in the internal operations PDF',async()=>{
  const {service}=setup();await service.export(user,{...window,format:'PDF'});
  expect(vi.mocked(pdf.renderOperationsReportPdf).mock.calls.at(-1)![0]).toMatchObject({expenses:{included:500,excluded:200},rows:[{profit:9500}]});
 });
});
function project(source:any,select:any):any {
 if(source==null)return null;
 if(Array.isArray(source))return source.map(row=>project(row,select));
 return Object.fromEntries(Object.entries(select).map(([key,spec]:[string,any])=>[key,spec===true?source[key]??null:project(source[key],spec.select)]));
}
function keys(value:any):string[] {
 if(!value || typeof value!=='object' || value instanceof Date)return [];
 return Object.entries(value).flatMap(([key,v])=>[key,...keys(v)]);
}
describe('B13 client document privacy',()=>{
 it('invoice PDF data contains no expense fields',async()=>{
  const source={id:'invoice',reference:1,amount:1000,fetAmount:75,status:'SENT',createdAt:new Date(),payments:[],trip:{id:'trip',reference:42,expenses:[{amount:500}],expensesIncluded:500,profit:9500}};
  const findFirst=vi.fn(async({select}:any)=>project(source,select));
  const settings={documentBranding:vi.fn(async()=>({companyName:'Example',wireInstructions:null}))};
  const service=new ReceivablesService({invoice:{findFirst},invoicePayment:{findMany:vi.fn(async()=>[])}} as never,{} as never,{visibleWhere:()=>({})} as never,settings as never,{visibleWhere:()=>({})} as never,{} as never);
  await service.renderPdf(user,'invoice');
  const data=vi.mocked(pdf.renderInvoicePdf).mock.calls.at(-1)![0];
  expect(keys(data).some(key=>/expense/i.test(key))).toBe(false);
  expect(JSON.stringify(findFirst.mock.calls[0])).not.toContain('expenses');
 });
 it('itinerary PDF data contains no expense fields',async()=>{
  const source={id:'itinerary',status:'DRAFT',trip:{id:'trip',reference:42,status:'COMPLETED',legs:[],passengers:[],expenses:[{amount:500}],expensesIncluded:500,profit:9500}};
  const findFirst=vi.fn(async({select}:any)=>project(source,select));
  const settings={documentBranding:vi.fn(async()=>({companyName:'Example',showLogo:false})),readUploadRaster:vi.fn(async()=>null)};
  const service=new ItinerariesService({itinerary:{findFirst}} as never,{} as never,{} as never,{} as never,settings as never);
  await service.renderPdf(user,'itinerary');
  const data=vi.mocked(pdf.renderItineraryPdf).mock.calls.at(-1)![0];
  expect(keys(data).some(key=>/expense/i.test(key))).toBe(false);
  expect(JSON.stringify(findFirst.mock.calls[0])).not.toContain('expenses');
 });
});

