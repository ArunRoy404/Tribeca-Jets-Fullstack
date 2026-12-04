"""B13 Expenses & Receipts: live captures, scoped reads, bytes, profit and teardown."""
from scenario_builder import Scenario,trip_setup,probe_user,MISSING

def main():
    s=Scenario(36,'Expenses & Receipts',__doc__)
    grants={'EXPENSES':['VIEW','CREATE','EDIT']}
    probe_user(s,'expenseA',permissions=grants);probe_user(s,'expenseB',permissions=grants)
    trip_setup(s,'expense','expenseA')
    s.register('broker','{{expenseAEmail}}');s.register('agent','agent@example.com');s.register('other','{{expenseBEmail}}')
    s.add('Upload own receipt','POST','/uploads/document',code=201,upload='sample-photo.png',save={'expenseReceipt':'url','expenseUpload':'id'})
    payload={'tripId':'{{expenseTrip}}','category':'CATERING','amount':420.05,'incurredOn':'2026-12-04','receiptUrl':'{{expenseReceipt}}'}
    s.add('Create expense with receipt','POST','/trip-expenses',payload,201,save={'expenseId':'id'},
          tests=["pm.test('Included by default',()=>pm.expect(pm.response.json().data.includedInProfit).to.eql(true));"])
    s.common_errors(body=payload,forbidden='agent')
    s.error('Other needs description',400,body={**payload,'category':'OTHER'})
    s.error('Money refuses third decimal',400,body={**payload,'amount':1.005})
    s.error('Unreadable receipt',400,body={**payload,'receiptUrl':'/api/uploads/'+MISSING})
    s.add('Create without receipt','POST','/trip-expenses',{'tripId':'{{expenseTrip}}','category':'TRANSPORTATION','amount':100},201,save={'expenseSecond':'id'})
    s.add('List expenses','GET','/trip-expenses',query={'tripId':'{{expenseTrip}}','page':1,'limit':10});s.common_errors(forbidden='agent')
    s.add('Expense totals','GET','/trip-expenses/stats',query={'tripId':'{{expenseTrip}}'});s.common_errors(forbidden='agent')
    s.add('Read expense detail','GET','/trip-expenses/{{expenseId}}');s.common_errors(forbidden='agent',missing=True)
    s.error('Outside another broker reach',404,actor='other')
    s.add('Original receipt bytes','GET','/trip-expenses/{{expenseId}}/receipt',binary='image/png');s.common_errors(forbidden='agent',missing=True)
    s.add('Edit expense','PATCH','/trip-expenses/{{expenseId}}',{'description':'Desk catering receipt','amount':400});s.common_errors(body={'amount':400},forbidden='agent',missing=True)
    s.error('Broker cannot exclude profit',403,body={'includedInProfit':False},actor='broker')
    s.add('Exclude all on trip','POST','/trip-expenses/include',{'tripId':'{{expenseTrip}}','included':False});s.common_errors(body={'tripId':'{{expenseTrip}}','included':False},forbidden='broker')
    s.add('Include selected expenses','POST','/trip-expenses/include',{'tripId':'{{expenseTrip}}','ids':['{{expenseId}}','{{expenseSecond}}'],'included':True})
    s.add('Trip profit uses expenses','GET','/trips/{{expenseTrip}}',tests=["pm.test('Profit after included expenses',()=>pm.expect(pm.response.json().data.profit).to.eql(9500));"])
    for fmt,mime in [('csv','text/csv'),('xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')]:
        s.add('Export '+fmt.upper(),'GET','/trip-expenses/export',query={'tripId':'{{expenseTrip}}','format':fmt},binary=mime)
        s.common_errors(forbidden='broker')
    s.add('Archive expense','DELETE','/trip-expenses/{{expenseId}}');s.common_errors(forbidden='broker',missing=True)
    s.add('Archived detail remains readable','GET','/trip-expenses/{{expenseId}}')
    s.add('Restore expense','POST','/trip-expenses/{{expenseId}}/restore');s.common_errors(forbidden='broker',missing=True)
    s.add('Bulk archive','POST','/trip-expenses/bulk-delete',{'ids':['{{expenseId}}','{{expenseSecond}}']});s.common_errors(body={'ids':['{{expenseId}}']},forbidden='broker')
    s.add('Bulk restore','POST','/trip-expenses/bulk-restore',{'ids':['{{expenseId}}','{{expenseSecond}}']});s.common_errors(body={'ids':['{{expenseId}}']},forbidden='broker')
    s.add('Cancel own probe trip','POST','/trips/{{expenseTrip}}/status',{'status':'CANCELLED','note':'Postman cancelled-trip refusal'})
    s.add('Cancelled trip refuses a cost','POST','/trip-expenses',payload,400)
    s.add('Teardown — archive all probe expenses','POST','/trip-expenses/bulk-delete',{'ids':['{{expenseId}}','{{expenseSecond}}']})
    s.add('Teardown — archive probe receipt','DELETE','/uploads/{{expenseUpload}}')
    s.add('Teardown — archive probe trip','DELETE','/trips/{{expenseTrip}}',code=204)
    s.add('Teardown — archive probe client','DELETE','/clients/{{expenseClient}}',code=204)
    s.add('Teardown — suspend first probe broker','PATCH','/users/{{expenseAId}}',{'status':'SUSPENDED'})
    s.add('Teardown — suspend second probe broker','PATCH','/users/{{expenseBId}}',{'status':'SUSPENDED'})
    s.finish()

if __name__=='__main__':main()
