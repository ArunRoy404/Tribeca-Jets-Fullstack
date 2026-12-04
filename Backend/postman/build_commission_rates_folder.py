"""B14a append-only probe rates, copied booking terms, overrides and permanent history."""
from scenario_builder import Scenario,probe_user,trip_setup
from datetime import datetime
from zoneinfo import ZoneInfo

def main():
    s=Scenario(38,'Commission Rates & Overrides',__doc__)
    probe_user(s,'rateBroker',permissions={'COMMISSIONS':['VIEW'],'TRIPS':['VIEW','CREATE','EDIT','VIEW_MONEY']})
    probe_user(s,'rateAccountant','ACCOUNTANT')
    probe_user(s,'rateEditor','ADMIN',{'COMMISSIONS':['VIEW','CREATE','EDIT']})
    s.register('agent','agent@example.com')
    s.register('otherBroker','broker@example.com')
    day=datetime.now(ZoneInfo('America/New_York')).date().isoformat()
    rate={'brokerId':'{{rateBrokerId}}','ownLeadPercent':20,'tribecaLeadPercent':10,'managementFeePercent':5,'effectiveFrom':day,'reason':'Postman initial terms'}
    pre=["const rateDay=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});pm.collectionVariables.set('rateToday',rateDay);"]
    s.vars['rateToday']=day
    rate['effectiveFrom']='{{rateToday}}'
    s.add('Append broker rate','POST','/commissions/rates',rate,201,pre=pre);s.common_errors(body=rate,forbidden='rateBroker')
    s.error('Past day refused',400,body={**rate,'effectiveFrom':'2020-01-01'})
    s.error('Reason required',400,body={k:v for k,v in rate.items() if k!='reason'})
    assistant=s.sessions['owner'].request('GET','/users?search=assistant%40example.com&status=ACTIVE&limit=1')[1]['data'][0]
    s.error('Recipient must be broker',400,body={**rate,'brokerId':assistant['id']})
    s.add('Read broker rate schedule','GET','/commissions/rates',query={'brokerId':'{{rateBrokerId}}','page':1,'limit':10});s.common_errors(forbidden='agent')
    s.error('Accountant cannot read rates',403,actor='rateAccountant')
    s.error('Other broker rates are hidden',404,actor='otherBroker')
    for percent in [21,22]:
        s.add('Append future schedule '+str(percent),'POST','/commissions/rates',{**rate,'ownLeadPercent':percent,'effectiveFrom':'2099-12-31','reason':'Postman replace scheduled terms'},201)
    s.add('Broker reads only current own rate','GET','/commissions/rates',actor='rateBroker',query={'brokerId':'{{rateBrokerId}}'})
    trip_setup(s,'rate','rateBroker')
    s.add('Find automatic commission','GET','/commissions',query={'tripId':'{{rateTrip}}'},save={'rateCommission':'0.id'})
    s.add('Copied commission detail','GET','/commissions/{{rateCommission}}');s.common_errors(missing=True)
    patch={'percentage':25,'managementFeePercent':0,'reason':'Postman percentage and fee override'}
    s.add('Override percentage and waive fee','PATCH','/commissions/{{rateCommission}}',patch);s.common_errors(body=patch,forbidden='rateBroker',missing=True)
    s.error('Changed percentage needs reason',400,body={'percentage':26})
    s.add('Zero percentage override','PATCH','/commissions/{{rateCommission}}',{'percentage':0,'reason':'Postman zero override'})
    s.add('Resend unchanged zero percentage','PATCH','/commissions/{{rateCommission}}',{'percentage':0})
    s.add('Override copied basis and amount','PATCH','/commissions/{{rateCommission}}',{'basis':'FLAT_FEE','amount':100,'reason':'Postman flat override'})
    s.error('Basis change still requires reason',400,body={'basis':'CUSTOM','amount':101})
    s.add('Return to zero percentage','PATCH','/commissions/{{rateCommission}}',{'basis':'PERCENT_OF_PROFIT','percentage':0,'reason':'Postman restore percentage basis'})
    s.add('Final settlement override','PATCH','/commissions/{{rateCommission}}',{'finalAmount':123.45,'reason':'Postman final settlement'})
    s.error('Editor without PAY cannot settle',403,body={'finalAmount':124,'reason':'Postman permission refusal'},actor='rateEditor')
    s.error('Changed final settlement needs reason',400,body={'finalAmount':124})
    s.add('Clear settlement with history','PATCH','/commissions/{{rateCommission}}',{'finalAmount':None,'reason':'Postman clear settlement'})
    s.add('Lead origin override','PATCH','/trips/{{rateTrip}}/lead-origin',{'leadOrigin':'TRIBECA','reason':'Postman origin correction'})
    s.common_errors(body={'leadOrigin':'TRIBECA','reason':'Postman origin correction'},forbidden='rateBroker',missing=True)
    s.add('Permanent filtered history','GET','/commissions/history',query={'brokerId':'{{rateBrokerId}}','tripId':'{{rateTrip}}','page':1,'limit':10});s.common_errors(forbidden='rateBroker')
    s.add('History search','GET','/commissions/history',query={'search':'Postman','brokerId':'{{rateBrokerId}}','from':day,'to':day})
    s.add('Create quote for copied terms','POST','/quotes',{'clientId':'{{rateClient}}','assignedBrokerId':'{{rateBrokerId}}','originAirportId':'{{rateOrigin}}','destinationAirportId':'{{rateDestination}}','departureDate':'2026-12-18','basePrice':20000,'operatorCost':10000,'fetEnabled':False},201,save={'rateQuote':'id'})
    s.add('Mark quote sent','POST','/quotes/{{rateQuote}}/send',{})
    s.add('Client accepts quote','POST','/quotes/{{rateQuote}}/approve',{})
    s.add('Book approved quote with automatic commission','POST','/trips/from-quote/{{rateQuote}}',{},201,save={'rateQuoteTrip':'id'})
    s.add('Find quote booking commission','GET','/commissions',query={'tripId':'{{rateQuoteTrip}}'},save={'rateQuoteCommission':'0.id'},tests=["pm.test('Rate copied at booking',()=>pm.expect(pm.response.json().data[0].rateId).to.be.a('string'));"])
    s.add('Lead origin recopies pending untouched commission','PATCH','/trips/{{rateQuoteTrip}}/lead-origin',{'leadOrigin':'TRIBECA','reason':'Postman recopy from original rate'})
    s.add('Read recopied commission','GET','/commissions/{{rateQuoteCommission}}',tests=["pm.test('Tribeca lead percentage copied',()=>pm.expect(pm.response.json().data.percentage).to.eql(10));"])
    s.add('History kind filter','GET','/commissions/history',query={'tripId':'{{rateQuoteTrip}}','kind':'LEAD_ORIGIN'})
    s.add('Summary prices commissions','GET','/reports/summary',query={'from':'2026-12-01','to':'2026-12-31'});s.common_errors(forbidden='agent')
    s.add('Broker totals price commissions','GET','/reports/brokers',query={'from':'2026-12-01','to':'2026-12-31'})
    for fmt,mime in [('CSV','text/csv'),('XLSX','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),('PDF','application/pdf')]:
        s.add('Report export '+fmt,'GET','/reports/export',query={'from':'2026-12-01','to':'2026-12-31','format':fmt},binary=mime);s.common_errors(forbidden='rateBroker')
    s.add('Settle and mark paid','PATCH','/commissions/{{rateCommission}}',{'finalAmount':123.45,'status':'PAID','method':'WIRE_TRANSFER','reason':'Postman paid settlement'})
    s.add('Paid terms cannot change','PATCH','/commissions/{{rateCommission}}',{'percentage':5,'reason':'Postman paid refusal'},400)
    s.add('Teardown — archive commission','DELETE','/commissions/{{rateCommission}}',code=204)
    s.add('Teardown — archive quote commission','DELETE','/commissions/{{rateQuoteCommission}}',code=204)
    s.add('Teardown — archive quote booking','DELETE','/trips/{{rateQuoteTrip}}',code=204)
    s.add('Teardown — archive quote','DELETE','/quotes/{{rateQuote}}',code=204)
    s.add('Teardown — archive trip','DELETE','/trips/{{rateTrip}}',code=204)
    s.add('Teardown — archive client','DELETE','/clients/{{rateClient}}',code=204)
    s.add('Teardown — suspend broker; rates/history retained','PATCH','/users/{{rateBrokerId}}',{'status':'SUSPENDED'})
    for key in ['rateAccountant','rateEditor']:s.add('Teardown — suspend '+key,'PATCH','/users/{{'+key+'Id}}',{'status':'SUSPENDED'})
    s.finish()

if __name__=='__main__':main()
