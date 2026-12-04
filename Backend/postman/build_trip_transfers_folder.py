"""B14b requests, decisions, direct FOLLOW/KEEP/SPLIT and broker reach."""
from scenario_builder import Scenario,probe_user,trip_setup
from datetime import datetime
from zoneinfo import ZoneInfo

def main():
    s=Scenario(39,'Trip Transfers',__doc__)
    for key in ['transferA','transferB']:
        probe_user(s,key,permissions={'TRIPS':['VIEW','CREATE','EDIT','VIEW_MONEY'],'COMMISSIONS':['VIEW']})
    probe_user(s,'transferDesk','ADMIN',{'TRIPS':['VIEW','ASSIGN','EDIT']})
    s.vars['transferToday']=datetime.now(ZoneInfo('America/New_York')).date().isoformat()
    for key in ['transferA','transferB']:
        s.add('Set owned '+key+' booking rate','POST','/commissions/rates',{'brokerId':'{{'+key+'Id}}','ownLeadPercent':20,'tribecaLeadPercent':10,'managementFeePercent':0,'effectiveFrom':'{{transferToday}}','reason':'Postman transfer terms'},201,
              pre=["pm.collectionVariables.set('transferToday',new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}));"])
    trip_setup(s,'transfer','transferA')
    req={'toBrokerId':'{{transferBId}}','note':'Postman requested desk handover'}
    s.add('Request handover','POST','/trips/{{transferTrip}}/transfer-requests',req,201,actor='transferA',save={'transferRequest':'id'});s.common_errors(body=req,missing=True)
    s.error('Pending duplicate refused',409,body=req,actor='transferA')
    s.error('Missing note',400,body={'toBrokerId':'{{transferBId}}'},actor='transferA')
    s.add('List own pending handovers','GET','/trips/transfer-requests',actor='transferA',query={'tripId':'{{transferTrip}}','status':'PENDING','page':1,'limit':10});s.common_errors()
    s.add('Trip detail includes pending request','GET','/trips/{{transferTrip}}')
    s.error('Incoming broker still outside trip reach',404,path='/trips/{{transferTrip}}',actor='transferB')
    s.add('Another visible requester cannot withdraw','POST','/trips/transfer-requests/{{transferRequest}}/withdraw',code=403)
    s.add('Requester withdraws','POST','/trips/transfer-requests/{{transferRequest}}/withdraw',code=201,actor='transferA');s.common_errors(missing=True)
    s.add('Request for decline','POST','/trips/{{transferTrip}}/transfer-requests',req,201,actor='transferA',save={'transferRequest':'id'})
    s.add('Desk declines with reason','POST','/trips/transfer-requests/{{transferRequest}}/decline',{'decisionNote':'Postman decline example'},201);s.common_errors(body={'decisionNote':'Postman decline example'},forbidden='transferA',missing=True)
    s.add('Request for approval','POST','/trips/{{transferTrip}}/transfer-requests',req,201,actor='transferA',save={'transferRequest':'id'})
    s.add('Desk approves FOLLOW and client reassignment','POST','/trips/transfer-requests/{{transferRequest}}/approve',{'commission':{'mode':'FOLLOW'},'reassignClient':True,'decisionNote':'Postman approved'},201);s.common_errors(body={},forbidden='transferA',missing=True)
    s.error('Closed decision conflict',409,body={})
    direct={'toBrokerId':'{{transferAId}}','commission':{'mode':'KEEP'}}
    s.error('Client reassignment needs CLIENTS ASSIGN',403,method='POST',path='/trips/{{transferTrip}}/transfer',body={**direct,'reassignClient':True},actor='transferDesk')
    s.add('Direct transfer KEEP','POST','/trips/{{transferTrip}}/transfer',direct,201);s.common_errors(body=direct,forbidden='transferB',missing=True)
    s.error('Same broker refused',400,body=direct)
    split={'toBrokerId':'{{transferBId}}','commission':{'mode':'SPLIT','split':[{'brokerId':'{{transferAId}}','sharePercent':33.33},{'brokerId':'{{transferBId}}','sharePercent':66.67}]}}
    s.add('Direct transfer SPLIT','POST','/trips/{{transferTrip}}/transfer',split,201)
    s.error('Split needs commission EDIT',403,body={**split,'toBrokerId':'{{transferAId}}'},actor='transferDesk')
    s.error('Shares must total 100',400,body={**split,'toBrokerId':'{{transferAId}}','commission':{'mode':'SPLIT','split':[{'brokerId':'{{transferAId}}','sharePercent':20},{'brokerId':'{{transferBId}}','sharePercent':20}]}})
    s.add('Split values round only at final cents','GET','/commissions',query={'tripId':'{{transferTrip}}'},save={'transferCommissionA':'0.id','transferCommissionB':'1.id'},tests=["pm.test('Exact split cents',()=>{const shares=pm.response.json().data;pm.expect(shares).to.have.length(2);pm.expect(shares.map(r=>r.estimatedAmount).sort((a,b)=>a-b)).to.eql([666.6,1333.4]);});"])
    for key in ['transferA','transferB']:s.add('Transfer history includes '+key,'GET','/commissions/history',query={'brokerId':'{{'+key+'Id}}','tripId':'{{transferTrip}}'})
    s.add('Clear broker through trip edit','PATCH','/trips/{{transferTrip}}',{'assignedBrokerId':None})
    s.add('First broker assignment uses central transfer','PATCH','/trips/{{transferTrip}}',{'assignedBrokerId':'{{transferAId}}'})
    s.add('Book without a broker','POST','/trips',{'clientId':'{{transferClient}}','type':'ONE_WAY','status':'BOOKED','basePrice':20000,'operatorCost':10000,'fetEnabled':False,'legs':[{'originAirportId':'{{transferOrigin}}','destinationAirportId':'{{transferDestination}}','departureDate':'2026-12-18'}]},201,save={'transferFirstTrip':'id'})
    s.add('Clear default desk owner before first broker','PATCH','/trips/{{transferFirstTrip}}',{'assignedBrokerId':None})
    s.add('First assignment raises automatic commission','PATCH','/trips/{{transferFirstTrip}}',{'assignedBrokerId':'{{transferAId}}'})
    s.add('Read first assignment commission','GET','/commissions',query={'tripId':'{{transferFirstTrip}}'},save={'transferFirstCommission':'0.id'},tests=["pm.test('One automatic copied row',()=>{const raised=pm.response.json().data;pm.expect(raised).to.have.length(1);pm.expect(raised[0].rateId).to.be.a('string');});"])
    s.add('Teardown — archive first assignment commission','DELETE','/commissions/{{transferFirstCommission}}',code=204)
    s.add('Teardown — archive first assignment trip','DELETE','/trips/{{transferFirstTrip}}',code=204)
    for key in ['transferCommissionA','transferCommissionB']:s.add('Teardown — archive '+key,'DELETE','/commissions/{{'+key+'}}',code=204)
    s.add('Teardown — archive trip','DELETE','/trips/{{transferTrip}}',code=204)
    s.add('Teardown — archive client','DELETE','/clients/{{transferClient}}',code=204)
    for key in ['transferA','transferB','transferDesk']:s.add('Teardown — suspend '+key,'PATCH','/users/{{'+key+'Id}}',{'status':'SUSPENDED'})
    s.finish()

if __name__=='__main__':main()
