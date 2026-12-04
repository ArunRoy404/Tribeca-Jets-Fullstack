"""Fresh-account Auth reset-code flow; consecutive runs never share an email-code limit."""
import json,uuid
from scenario_builder import Scenario,probe_user,COLLECTION
from builder_common import Session,example,copy_folder_login,ensure_variables
from collection_order import place_folder

def main():
    s=Scenario(4,'Password reset',__doc__)
    probe_user(s,'resetCodeProbe','BROKER',{})
    s.add('Request reset code','POST','/auth/forgot-password',{'email':'{{resetCodeProbeEmail}}'},save={'freshResetCode':'devCode.code'})
    s.error('Invalid address',400,body={'email':'invalid-address'},actor=None)
    s.error('Unregistered address has identical shape',200,body={'email':'no-account-'+uuid.uuid4().hex+'@example.com'},actor=None)
    # Error probes have their own address/cookies, never the working reset flow.
    limits=s.sessions['owner'].request('GET','/settings')[1]['data']['rateLimits']
    send_limit=limits['codeSendLimit']
    if send_limit is not None:
        rate=Session(None);rate_body={'email':'postman-reset-limit-'+uuid.uuid4().hex+'@example.com'}
        for _ in range(send_limit):
            assert rate.request('POST','/auth/forgot-password',rate_body)[0]==200
        result=rate.request('POST','/auth/forgot-password',rate_body)
        s.current['response'].append(example('429 · Too many code requests','POST','/auth/forgot-password',*result,req_body=rate_body))
    s.add('Resend reset code','POST','/auth/forgot-password/resend',{},save={'freshResetCode':'devCode.code'})
    s.error('Missing reset cookie',400,body={},actor=None)
    if send_limit is not None:
        rate=Session(None);rate_body={'email':'postman-resend-limit-'+uuid.uuid4().hex+'@example.com'}
        status,invited=s.sessions['owner'].request('POST','/users/invite',{**rate_body,'firstName':'Postman','lastName':'Resend limit','role':'BROKER'})
        assert status==201,invited
        try:
            assert rate.request('POST','/auth/forgot-password',rate_body)[0]==200
            for _ in range(send_limit-1):assert rate.request('POST','/auth/forgot-password/resend',{})[0]==200
            result=rate.request('POST','/auth/forgot-password/resend',{})
            s.current['response'].append(example('429 · Too many resends','POST','/auth/forgot-password/resend',*result,req_body={}))
        finally:
            assert s.sessions['owner'].request('DELETE','/users/'+invited['data']['user']['id']+'/invitation')[0]==200
    s.error('Wrong code',400,method='POST',path='/auth/forgot-password/verify',body={'code':'not-six-digits'})
    s.add('Verify reset code','POST','/auth/forgot-password/verify',{'code':'{{freshResetCode}}'})
    s.error('Missing challenge',400,body={'code':'123456'},actor=None)
    s.vars['freshResetPassword']='ResetFlow9!'+uuid.uuid4().hex
    body={'newPassword':'{{freshResetPassword}}','confirmPassword':'{{freshResetPassword}}'}
    s.add('Set new password','POST','/auth/reset-password',body,pre=["pm.collectionVariables.set('freshResetPassword','ResetFlow9!'+pm.variables.replaceIn('{{$guid}}')); "])
    s.error('No verified reset cookie',400,body=body,actor=None)
    s.add('Teardown — suspend reset probe','PATCH','/users/{{resetCodeProbeId}}',{'status':'SUSPENDED'})
    copy_folder_login(s.collection,s.folder)
    ensure_variables(s.collection,{k:''for k in s.vars})
    auth=next(f for f in s.collection['item']if f['name'].startswith('01 '))
    auth['item']=[f for f in auth['item']if not f['name'].startswith('04 ')]+[s.folder]
    auth['item'].sort(key=lambda f:f['name'].split(' ',1)[0])
    place_folder(s.collection,auth)
    COLLECTION.write_text(json.dumps(s.collection,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Built Auth / Password reset: fresh probe, checked examples and explicit teardown')

if __name__=='__main__':main()
