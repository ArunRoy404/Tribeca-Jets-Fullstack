"""Audit labels; optionally fill missing success captures from a real Newman JSON report.

Usage: python postman/audit_collection.py [private-newman-result.json ...]
Only successful executions without failed assertions can supply an example.
Requests without a status assertion receive one for their documented status.
"""
import json,pathlib,re,sys
from builder_common import example,status_test

COLLECTION=pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')

def leaves(items):
    for item in items:
        if 'item'in item:yield from leaves(item['item'])
        else:yield item

def key(item):
    req=item['request'];u=req['url']
    path=u.get('path',[]) if isinstance(u,dict) else u
    return item['name'],req['method'],tuple(path) if isinstance(path,list) else path

def main():
    collection=json.loads(COLLECTION.read_text(encoding='utf-8'));rows=list(leaves(collection['item']))
    candidates={}
    for source in sys.argv[1:]:
        report=json.loads(pathlib.Path(source).read_text(encoding='utf-8'))
        for run in report['run']['executions']:
            response=run.get('response',{})
            if 200<=response.get('code',0)<300 and not any(a.get('error')for a in run.get('assertions',[])):
                candidates[key(run['item'])]=run
    filled=assertions=0
    for item in rows:
        if not item.get('response') and key(item)in candidates:
            run=candidates[key(item)];response=run['response'];code=response['code']
            raw=bytes(response['stream']['data']).decode('utf-8')
            payload=json.loads(raw) if raw else None
            req=item['request'];path=req['url']['raw'].replace('{{baseUrl}}','')
            item['response']=[example(f'{code} · Captured success',req['method'],path,code,payload)]
            filled+=1
        item['event']=[e for e in item.get('event',[])if not any('Documented response status' in line for line in e.get('script',{}).get('exec',[]))]
        source='\n'.join('\n'.join(e.get('script',{}).get('exec',[]))for e in item.get('event',[])if e['listen']=='test')
        if item.get('response') and not re.search(r'(?:status\(|response\.code|response\[.code)',source):
            expected=next((r['code']for r in item['response']if 200<=r['code']<300),item['response'][0]['code'])
            item.setdefault('event',[]).append(status_test(expected,'Documented response status'))
            assertions+=1
    bad=[];missing=[]
    for item in rows:
        if not item.get('response'):missing.append(item['name'])
        for capture in item.get('response',[]):
            match=re.search(r'\b([1-5]\d{2})\b',capture['name'])
            if not match or int(match[1])!=capture['code']:bad.append((item['name'],capture['name'],capture['code']))
    COLLECTION.write_text(json.dumps(collection,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'requests':len(rows),'examples':sum(len(i.get('response',[]))for i in rows),'filled':filled,'statusAssertionsAdded':assertions,'mislabels':bad,'missingExamples':missing},ensure_ascii=False))
    if bad or missing:raise SystemExit(1)

if __name__=='__main__':main()
