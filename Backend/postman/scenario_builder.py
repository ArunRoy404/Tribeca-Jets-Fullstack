"""Shared live capture/runtime machinery for the B12b–B15b scenario folders.

No API is called on import. Every request is captured and label checked; the
same ordered scenario runs in Newman using fresh runtime ids. Query/body field
documentation comes from the running API's own OpenAPI contract.
"""
from __future__ import annotations
import base64
import hashlib
import json
import os
import pathlib
import re
import urllib.request
import uuid
from urllib.parse import urlencode
from builder_common import (BASE, PASSWORD, Session, WRITE_HEADERS, MISSING, FIXTURES,
                            copy_folder_login, ensure_variables, example, script, status_test, url)
from collection_order import place_folder

COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')
EMAILS = {'owner': 'admin@example.com', 'broker': 'broker@example.com',
          'agent': 'agent@example.com', 'assistant': 'assistant@example.com'}

def actor_script(email, tag):
    # Request-level login runs after the common folder login, including CSRF.
    return [f"if (pm.variables.get('_sessionAs') !== {json.dumps(tag)}) {{",
        "const scenarioLogin = await pm.sendRequest({url: pm.variables.get('baseUrl') + '/auth/login', method:'POST',",
        "header:{'Content-Type':'application/json'}, body:{mode:'raw',raw:JSON.stringify({",
        f"email: pm.variables.replaceIn({json.dumps(email)}), password: pm.collectionVariables.get('password')"+"})}});",
        "pm.expect(scenarioLogin.code, 'scenario login').to.eql(200);",
        f"pm.variables.set('_sessionAs', {json.dumps(tag)});",
        "for (const scenarioHeader of scenarioLogin.headers.all()) { const scenarioCsrf = scenarioHeader.key.toLowerCase()==='set-cookie' && /tj_csrf=([^;]+)/.exec(scenarioHeader.value); if(scenarioCsrf) pm.collectionVariables.set('csrfToken',scenarioCsrf[1]); }",
        "}"]

def describe(schema):
    parts = [schema.get('description', ''), schema.get('type', '')]
    if 'enum' in schema: parts.append('Case sensitive: ' + ' | '.join(map(str,schema['enum'])))
    for field, label in [('default','Default'),('minimum','Minimum'),('maximum','Maximum'),('minLength','Min length'),('maxLength','Max length'),('format','Format'),('pattern','Pattern')]:
        if field in schema: parts.append(f'{label}: {schema[field]}')
    for field in ['anyOf','oneOf','allOf']:
        if field in schema:parts.extend(describe(child) for child in schema[field])
    if 'items' in schema:parts.append('Each item: '+describe(schema['items']))
    for field,label in [('minItems','Min items'),('maxItems','Max items'),('multipleOf','Multiple of')]:
        if field in schema:parts.append(f'{label}: {schema[field]}')
    return '; '.join(str(x) for x in parts if x)

class Scenario:
    def __init__(self, serial, title, description):
        if BASE != 'http://localhost:4100/api': raise SystemExit('Requires the isolated 4100 API')
        self.collection=json.loads(COLLECTION.read_text(encoding='utf-8'))
        self.folder={'name':f'{serial:02d} · {title}','description':description,'item':[]}
        self.vars={};self.sessions={};self.current=None
        with urllib.request.urlopen(BASE+'/docs-json') as response:self.openapi=json.load(response)
        self.register('owner',EMAILS['owner'])
    def register(self, actor, email):
        EMAILS[actor]=email
        self.sessions[actor]=Session(self.resolve(email))
    def resolve(self,value):
        if value is None:return None
        text=json.dumps(value)
        for key,val in self.vars.items():text=text.replace('{{'+key+'}}',str(val))
        return json.loads(text)
    def operation(self,method,path):
        path=path.split('?')[0]
        for route,entry in self.openapi['paths'].items():
            if re.fullmatch(re.sub(r'\{[^}]+\}',r'[^/]+',route),'/api'+path):return entry.get(method.lower(),{})
        return {}
    def query(self,method,path,values):
        params=[];remaining=dict(values or {})
        for field in self.operation(method,path).get('parameters',[]):
            if field.get('in')!='query':continue
            key=field['name'];schema=field.get('schema',{})
            enabled=key in remaining
            val=remaining.pop(key,None) if enabled else schema.get('default',(schema.get('enum') or [''])[0])
            params.append({'key':key,'value':str(val).lower() if isinstance(val,bool) else str(val or ''),
                           'description': ('Required. ' if field.get('required') else 'Optional. ')+describe(schema),
                           **({} if enabled else {'disabled':True})})
        for key,val in remaining.items():params.append({'key':key,'value':str(val),'description':'Explicit scenario filter; validated by API.'})
        return params
    def body(self,method,path,payload):
        op=self.operation(method,path);schema=op.get('requestBody',{}).get('content',{}).get('application/json',{}).get('schema',{})
        if '$ref'in schema:schema=self.openapi.get('components',{}).get('schemas',{}).get(schema['$ref'].split('/')[-1],{})
        fields=schema.get('properties',{});required=schema.get('required',[])
        lines=[]
        for line in json.dumps(payload,ensure_ascii=False,indent=2).splitlines():
            match=re.match(r'\s*"([^"]+)":',line)
            if match:
                key=match.group(1);line+=' // '+('Required. ' if key in required else 'Optional. ')+describe(fields.get(key,{}))
            lines.append(line)
        return {'mode':'raw','raw':'\n'.join(lines),'options':{'raw':{'language':'json'}}}
    def add(self,label,method,path,body=None,code=200,actor='owner',save=None,query=None,tests=None,pre=None,upload=None,binary=None):
        if actor not in self.sessions:self.register(actor,EMAILS[actor])
        session=self.sessions[actor];params=self.query(method,path,query)
        actual=self.resolve(path)
        enabled={p['key']:self.resolve(p['value']) for p in params if not p.get('disabled')}
        if enabled:actual+='?'+urlencode(enabled)
        payload=self.resolve(body)
        result=session.upload(actual,FIXTURES/upload) if upload else session.request(method,actual,payload)
        raw=result[1]
        captured=example(f'{code} · {label}',method,actual,result[0],None if isinstance(raw,bytes) else raw,req_body=payload)
        if isinstance(raw,bytes):
            captured['body']=raw.decode('latin-1');captured['_postman_previewlanguage']='text'
            captured['header']=[{'key':'Content-Type','value':binary or 'application/octet-stream'}]
        request={'method':method,'url':url(path,params),'header':WRITE_HEADERS if method!='GET' else [],'description':label}
        before=list(pre or []);after=[]
        if actor!='owner':before=actor_script(EMAILS[actor],actor)+before
        if body is not None:request['body']=self.body(method,path,body)
        if upload:
            request['header']=[h for h in WRITE_HEADERS if h['key']!='Content-Type']
            request['body']={'mode':'formdata','formdata':[{'key':'file','type':'file','src':f'postman/fixtures/{upload}','description':'Required receipt/document; type is sniffed from the bytes.'}]}
        for key,expr in (save or {}).items():
            value=raw['data']
            for field in expr.split('.') if expr else []:value=value[int(field)] if field.isdigit() else value[field]
            self.vars[key]=value
            js=''.join(f'[{x}]'if x.isdigit() else '.'+x for x in expr.split('.') if x)
            after.append(f"pm.collectionVariables.set('{key}',pm.response.json().data{js});")
        if binary:
            if upload:raise ValueError('Upload response is JSON')
            if 'receipt' in path:
                fixture=(FIXTURES/'sample-photo.png').read_bytes()
                assert raw==fixture,'Vouched receipt bytes differ from uploaded fixture'
                digest=hashlib.sha256(fixture).hexdigest()
                after.append(f"pm.test('Original receipt bytes',()=>pm.expect(CryptoJS.SHA256(CryptoJS.lib.WordArray.create(pm.response.stream)).toString()).to.eql('{digest}'));")
            elif binary=='application/pdf':
                assert raw.startswith(b'%PDF-'),'PDF bytes must not be JSON-wrapped'
                after.append("pm.test('PDF bytes, not JSON',()=>pm.expect(pm.response.text().slice(0,5)).to.eql('%PDF-'));")
            else:after.append("pm.test('Export bytes, not JSON wrapper',()=>pm.expect(pm.response.text()).not.to.include('\\\"success\\\":true'));")
        events=[status_test(code,label)]
        if before:events.insert(0,script('prerequest',before))
        if after or tests:events.append(script('test',after+list(tests or [])))
        item={'name':f'{len(self.folder["item"])+1:02d} · {label}','request':request,'response':[captured],'event':events}
        self.folder['item'].append(item);self.current=item;self.current_actor=actor
        return raw['data'] if isinstance(raw,dict) and 'data'in raw else raw
    def error(self,label,code,method=None,path=None,body=None,actor='owner'):
        item=self.current;req=item['request'];method=method or req['method']
        path=self.resolve(path or req['url']['raw'].replace('{{baseUrl}}',''))
        session=Session(None) if actor is None else self.sessions.get(actor) or Session(EMAILS[actor])
        result=session.request(method,path,self.resolve(body))
        item['response'].append(example(f'{code} · {label}',method,path,*result,req_body=self.resolve(body)))
    def common_errors(self,body=None,forbidden=None,missing=False):
        req=self.current['request'];path=req['url']['raw'].replace('{{baseUrl}}','').split('?')[0]
        self.error('No session',401,path=path,body=body,actor=None)
        if forbidden:self.error('No permission',403,path=path,body=body,actor=forbidden)
        if missing:
            absent=re.sub(r'\{\{[^}]+\}\}(?=/|$)',MISSING,path,count=1)
            self.error('Unknown record',404,path=absent,body=body,actor=self.current_actor)
            malformed=re.sub(r'\{\{[^}]+\}\}(?=/|$)','not-a-uuid',path,count=1)
            self.error('Malformed UUID',400,path=malformed,body=body,actor=self.current_actor)
    def finish(self):
        copy_folder_login(self.collection,self.folder)
        ensure_variables(self.collection,{'password':PASSWORD,**{k:'' for k in self.vars}})
        place_folder(self.collection,self.folder)
        COLLECTION.write_text(json.dumps(self.collection,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print(f'Built {self.folder["name"]}: {len(self.folder["item"])} requests, '+str(sum(len(i['response'])for i in self.folder['item']))+' checked examples')

def probe_user(s,key,role='BROKER',permissions=None):
    email_key=key+'Email';s.vars[email_key]=f'postman-{key.lower()}-{uuid.uuid4().hex}@example.com'
    payload={'email':'{{'+email_key+'}}','firstName':'Postman','lastName':key,'role':role}
    if permissions is not None:payload['permissions']=permissions
    s.add('Invite '+key+' probe','POST','/users/invite',payload,201,save={key+'Id':'user.id'},
          pre=[f"pm.collectionVariables.set('{email_key}','postman-{key.lower()}-'+pm.variables.replaceIn('{{{{$guid}}}}')+'@example.com');"])
    # Activate through the existing log-driver code flow; no link/debug endpoint.
    reset=Session(None)
    status,result=reset.request('POST','/auth/forgot-password',{'email':s.vars[email_key]})
    assert status==200,result
    code=result['data']['devCode']['code']
    assert reset.request('POST','/auth/forgot-password/verify',{'code':code})[0]==200
    assert reset.request('POST','/auth/reset-password',{'newPassword':PASSWORD,'confirmPassword':PASSWORD})[0]==200
    s.current['event'].append(script('test',[
        "const probeBase=pm.variables.get('baseUrl');",
        "async function activateProbe(path,payload){ const reply=await pm.sendRequest({url:probeBase+path,method:'POST',header:{'Content-Type':'application/json','X-CSRF-Token':pm.collectionVariables.get('csrfToken')},body:{mode:'raw',raw:JSON.stringify(payload)}}); pm.expect(reply.code,path).to.eql(200); return reply.json().data; }",
        f"const probeReset=await activateProbe('/auth/forgot-password',{{email:pm.collectionVariables.get('{email_key}')}});",
        "await activateProbe('/auth/forgot-password/verify',{code:probeReset.devCode.code});",
        "await activateProbe('/auth/reset-password',{newPassword:pm.collectionVariables.get('password'),confirmPassword:pm.collectionVariables.get('password')});",
    ]))
    EMAILS[key]='{{'+email_key+'}}';s.register(key,EMAILS[key])

def trip_setup(s,prefix,broker_key=None):
    s.add('Pick two live airports','GET','/airports',query={'limit':2},save={prefix+'Origin':'0.id',prefix+'Destination':'1.id'})
    if broker_key:
        broker_id='{{'+broker_key+'Id}}'
    else:
        s.add('Pick seeded broker','GET','/users',query={'search':'broker@example.com','limit':1},save={prefix+'Broker':'0.id'})
        broker_id='{{'+prefix+'Broker}}'
    s.add('Create own probe client','POST','/clients',{'firstName':'Postman','lastName':prefix,'assignedBrokerId':broker_id},201,save={prefix+'Client':'id'})
    s.add('Book own probe trip','POST','/trips',{'clientId':'{{'+prefix+'Client}}','assignedBrokerId':broker_id,'type':'ONE_WAY','status':'BOOKED',
        'basePrice':20000,'operatorCost':10000,'fetEnabled':False,'legs':[{'originAirportId':'{{'+prefix+'Origin}}','destinationAirportId':'{{'+prefix+'Destination}}','departureDate':'2026-12-18'}]},201,save={prefix+'Trip':'id'})
