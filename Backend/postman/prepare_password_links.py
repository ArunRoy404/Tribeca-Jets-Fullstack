"""Prepare fresh single-use Auth tokens in an external Newman environment file.
Only the isolated log-driver API is supported; credentials are never printed.
"""
import json,os,pathlib,sys,uuid
from builder_common import BASE,PASSWORD,Session
from password_link_capture import log_position,read_link
from b09_security import expect_status

def main():
    if BASE!='http://localhost:4100/api':raise SystemExit('Requires isolated API')
    target=pathlib.Path(sys.argv[1]).resolve()
    if target.is_relative_to(pathlib.Path(__file__).resolve().parent.parent.parent):raise SystemExit('Token environment must be outside the repository')
    owner,anon=Session('admin@example.com'),Session(None)
    values={}
    for variable,idvar in [('invitationToken','b9AuthInvitationId'),('resetToken','b9AuthResetId')]:
        email='postman-link-'+uuid.uuid4().hex+'@example.com'
        start=log_position()
        row=expect_status(owner.request('POST','/users/invite',{'email':email,'firstName':'Postman','lastName':'Link','role':'BROKER'}),201)['data']['user']
        token=read_link(email,start)
        if variable=='resetToken':
            expect_status(anon.request('POST','/auth/set-password',{'token':token,'password':PASSWORD}),200)
            start=log_position()
            expect_status(owner.request('POST','/users/'+row['id']+'/password-reset'),200)
            token=read_link(email,start)
        values[variable]=token;values[idvar]=row['id']
    env=json.loads(pathlib.Path(__file__).with_name('Local.postman_environment.json').read_text())
    env['values'] += [{'key':k,'value':v,'enabled':True,'type':'secret'}for k,v in values.items()]
    target.write_text(json.dumps(env),encoding='utf-8')
    print('Prepared fresh isolated password links in external environment')

if __name__=='__main__':main()
