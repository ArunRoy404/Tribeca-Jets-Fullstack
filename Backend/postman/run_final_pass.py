"""Run Newman against 4100 with fresh password links and private JSON reports.

From Backend: POSTMAN_BASE=http://localhost:4100/api POSTMAN_MAIL_LOG=<private log>
python postman/run_final_pass.py [full | folder-name ...]
Reports and single-use token environments remain outside the repository.
"""
import json,os,pathlib,shutil,subprocess,sys,tempfile,time
from prepare_password_links import main as prepare_links

def main():
    root=pathlib.Path(__file__).resolve().parent.parent
    if pathlib.Path.cwd()!=root:raise SystemExit('Run from Backend so fixture paths resolve')
    target=pathlib.Path(tempfile.gettempdir())/('tribeca-newman-'+str(time.time_ns()))
    target.mkdir()
    env=target/'environment.json'
    original=sys.argv
    sys.argv=[__file__,str(env)]
    if not original[1:] or 'full' in original[1:] or any('Auth' in arg or 'Password links' in arg for arg in original[1:]):
        prepare_links()
    else:
        shutil.copyfile(root/'postman'/'Local.postman_environment.json',env)
    sys.argv=original
    cmd=[shutil.which('npx.cmd') or shutil.which('npx'),'--no-install','newman','run','postman/Tribeca-Jets-API.postman_collection.json','-e',str(env),'--env-var','baseUrl=http://localhost:4100/api','--reporters','json','--reporter-json-export',str(target/'result.json'),'--timeout-request','30000','--timeout-script','60000']
    for folder in original[1:]:
        if folder!='full':cmd+=['--folder',folder]
    result=subprocess.run(cmd,cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
    env.unlink(missing_ok=True)
    report=target/'result.json'
    if not report.exists():
        print(result.stdout[-3000:]);print(result.stderr[-3000:]);raise SystemExit(result.returncode or 1)
    run=json.loads(report.read_text(encoding='utf-8'))['run']
    summary={'folders':original[1:] or ['full'],'stats':run['stats'],'failures':[{'source':f.get('source',{}).get('name'),'error':f['error'].get('message')}for f in run['failures']]}
    (target/'summary.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
    print('Private Newman report:',target)
    print(json.dumps(summary,ensure_ascii=False))
    raise SystemExit(result.returncode)

if __name__=='__main__':main()
