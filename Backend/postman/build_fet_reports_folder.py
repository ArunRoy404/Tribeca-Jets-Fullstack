"""B12b snapshot reports, real downloads, log-only sends and retained accounting history."""
from scenario_builder import Scenario,probe_user
import time

def main():
    s=Scenario(37,'FET Reports',__doc__)
    probe_user(s,'reportAccountant','ACCOUNTANT')
    s.register('broker','broker@example.com')
    saved=s.add('Save Accountant settings','GET','/settings',tests=["pm.collectionVariables.set('savedReportAccountant',JSON.stringify(pm.response.json().data.accountant));"])['accountant']
    settings={'accountant':{'accountantName':'Postman Accountant','accountantEmail':'postman-accountant@example.com','accountantCc':['postman-cc@example.com'],'fetReportSubject':'Postman {report_number}','fetReportBody':'Report {report_number} attached.','fetReportPeriod':'MONTH'}}
    s.add('Accountant compose defaults round trip','PATCH','/settings',settings);s.common_errors(body=settings,forbidden='broker')
    s.add('Create report probe client','POST','/clients',{'firstName':'Postman','lastName':'Report'},201,save={'reportClient':'id'})
    s.add('Create taxable invoice','POST','/receivables',{'clientId':'{{reportClient}}','description':'Snapshot report probe','amount':10000,'chargeFet':True,'status':'SENT'},201,save={'reportInvoice':'id'})
    s.add('Record payment','POST','/receivables/{{reportInvoice}}/payments',{'amount':5375,'paidAt':'2026-11-01','method':'WIRE_TRANSFER'},201,save={'reportPayment':'payments.0.id'})
    s.add('Find owned entry','GET','/fet/entries',query={'clientId':'{{reportClient}}'},save={'reportEntry':'0.id'})
    s.add('Report compose defaults','GET','/fet/report-defaults');s.common_errors(forbidden='broker')
    selection={'entryIds':['{{reportEntry}}']}
    s.add('Generate selected snapshot','POST','/fet/reports',selection,201,save={'reportId':'id'});s.common_errors(body=selection,forbidden='broker')
    s.error('Conflicting selectors',400,body={**selection,'month':'2026-11'})
    s.error('Unknown entry selection',400,body={'entryIds':['00000000-0000-4000-8000-000000000000']})
    for body in [{'month':'2026-11'},{'quarter':'2026-Q4'},{'from':'2026-11-01','to':'2026-11-30'},{'outstanding':True}]:
        s.add('Generate '+next(iter(body))+' snapshot','POST','/fet/reports',body,201,save={'reportExtra':'id'})
        s.add('Archive extra snapshot','DELETE','/fet/reports/{{reportExtra}}')
    s.add('Report history','GET','/fet/reports',query={'page':1,'limit':10});s.common_errors(forbidden='broker')
    s.add('Accountant snapshot without client names','GET','/fet/reports/{{reportId}}',actor='reportAccountant',tests=["pm.test('No client relation in report',()=>pm.expect(pm.response.text()).not.to.include('clientName'));"])
    s.common_errors(forbidden='broker',missing=True)
    for fmt,mime in [('pdf','application/pdf'),('xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),('csv','text/csv')]:
        s.add('Download '+fmt.upper(),'GET','/fet/reports/{{reportId}}/file',query={'format':fmt},binary=mime);s.common_errors(forbidden='broker',missing=True)
    s.add('Archive snapshot','DELETE','/fet/reports/{{reportId}}');s.common_errors(forbidden='broker',missing=True)
    s.add('Archived snapshot detail','GET','/fet/reports/{{reportId}}')
    s.add('Restore snapshot','POST','/fet/reports/{{reportId}}/restore');s.common_errors(forbidden='broker',missing=True)
    mail={'fetReportId':'{{reportId}}','toEmail':'postman-accountant@example.com','subject':'Postman FET snapshot','body':'Snapshot attached.','attachPdf':True}
    s.add('Queue log-only accountant email','POST','/emails',mail,201,save={'reportEmail':'id'});s.common_errors(body=mail,forbidden='broker')
    for _ in range(50):
        _,reply=s.sessions['owner'].request('GET',s.resolve('/emails/{{reportEmail}}'))
        if reply['data']['status']!='QUEUED':break
        time.sleep(.1)
    s.add('Log driver records LOGGED not SENT','GET','/emails/{{reportEmail}}',pre=["for(let i=0;i<50;i++){const r=await pm.sendRequest(pm.variables.get('baseUrl')+'/emails/'+pm.collectionVariables.get('reportEmail'));if(r.json().data.status!=='QUEUED')break;await new Promise(resolve=>setTimeout(resolve,100));}"],tests=["pm.test('No real delivery',()=>pm.expect(pm.response.json().data.status).to.eql('LOGGED'));"])
    s.add('LOGGED leaves entry unreported','GET','/fet/entries/{{reportEntry}}',tests=["pm.test('Not reported',()=>pm.expect(pm.response.json().data.reportedAt).to.eql(null));"])
    s.add('Teardown — archive report','DELETE','/fet/reports/{{reportId}}')
    s.add('Teardown — withdraw payment','DELETE','/receivables/{{reportInvoice}}/payments/{{reportPayment}}')
    s.add('Teardown — archive invoice','DELETE','/receivables/{{reportInvoice}}',code=204)
    s.add('Teardown — archive client','DELETE','/clients/{{reportClient}}',code=204)
    s.add('Teardown — restore Accountant settings exactly','PATCH','/settings',{'accountant':saved},pre=["pm.request.body.raw=JSON.stringify({accountant:JSON.parse(pm.collectionVariables.get('savedReportAccountant'))});"])
    s.add('Teardown — suspend Accountant','PATCH','/users/{{reportAccountantId}}',{'status':'SUSPENDED'})
    s.finish()

if __name__=='__main__':main()
