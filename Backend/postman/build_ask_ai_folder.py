"""B15b off-only assistant calls; switch checks use a fake key, never a provider request. Teardown clears the fake credential and leaves both switches off."""
from scenario_builder import Scenario,probe_user
from builder_common import PASSWORD

def main():
    s=Scenario(41,'Ask AI (disabled)',__doc__)
    probe_user(s,'askAdmin','ADMIN');probe_user(s,'askAccountant','ACCOUNTANT')
    probe_user(s,'askRate','BROKER',{})
    s.register('agent','agent@example.com')
    s.add('Ensure Ask AI is off','PATCH','/settings/whatsapp/ask-ai',{'enabled':False});s.common_errors(body={'enabled':False},forbidden='askAdmin')
    s.error('Partner cannot toggle',403,body={'enabled':False},actor='agent')
    s.error('Accountant cannot toggle',403,body={'enabled':False},actor='askAccountant')
    s.add('Read disabled status','GET','/assistant/status',tests=["pm.test('Disabled',()=>pm.expect(pm.response.json().data.enabled).to.eql(false));"]);s.common_errors(forbidden='agent')
    s.error('Accountant cannot read assistant',403,actor='askAccountant')
    s.add('Context suggestions','GET','/assistant/suggestions',query={'context':'trips'});s.common_errors(forbidden='agent')
    s.error('Oversized context',400,path='/assistant/suggestions?context='+('x'*81))
    ask={'question':'Show my upcoming trips','context':'trips'}
    s.add('Disabled assistant refuses before provider','POST','/assistant/ask',ask,409);s.common_errors(body=ask,forbidden='agent')
    s.error('Accountant cannot ask',403,body=ask,actor='askAccountant')
    s.error('Empty question',400,body={'question':''})
    # 20 * the isolated process multiplier (20). No provider is reached.
    for _ in range(400):
        status,reply=s.sessions['askRate'].request('POST','/assistant/ask',ask)
        assert status==409,reply
    s.error('Per-user cost guard',429,body=ask,actor='askRate')
    s.add('Reset own conversation','POST','/assistant/reset');s.common_errors(forbidden='agent')
    s.add('Missing password refuses enable','PATCH','/settings/whatsapp/ask-ai',{'enabled':True},400)
    s.add('Wrong password refuses enable','PATCH','/settings/whatsapp/ask-ai',{'enabled':True,'currentPassword':'wrong-current-password'},400)
    s.add('Missing API key refuses enable','PATCH','/settings/whatsapp/ask-ai',{'enabled':True,'currentPassword':PASSWORD},400)
    s.add('Store fake key without calling provider','PATCH','/settings/whatsapp',{'currentPassword':PASSWORD,'openaiApiKey':'postman-local-fake-key','openaiModel':'postman-local-model'})
    s.add('Owner enables independently of WhatsApp','PATCH','/settings/whatsapp/ask-ai',{'enabled':True,'currentPassword':PASSWORD})
    s.add('Read enabled status without asking','GET','/assistant/status',tests=["pm.test('Enabled',()=>pm.expect(pm.response.json().data.enabled).to.eql(true));"])
    s.add('Switch off before any ask','PATCH','/settings/whatsapp/ask-ai',{'enabled':False})
    s.add('Teardown — clear fake key','PATCH','/settings/whatsapp',{'currentPassword':PASSWORD,'openaiApiKey':None,'openaiModel':None})
    for key in ['askAdmin','askAccountant','askRate']:s.add('Teardown — suspend '+key,'PATCH','/users/{{'+key+'Id}}',{'status':'SUSPENDED'})
    s.add('Teardown — leave Ask AI off','PATCH','/settings/whatsapp/ask-ai',{'enabled':False})
    s.finish()

if __name__=='__main__':main()
