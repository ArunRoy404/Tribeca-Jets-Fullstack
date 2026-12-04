"""B9 extension for the existing Users builder. No code runs on import.
All examples are live and checked by builder_common.example. Probe cleanup is
explicit, both during capture and as the folder's final requests.
"""
from __future__ import annotations
import json
import uuid
from builder_common import MISSING, PASSWORD, Session, WRITE_HEADERS, example, script, status_test, url


def expect_status(result, status):
    if result[0] != status:
        raise SystemExit(f'B9 setup expected {status}, received {result[0]}')
    return result[1]


def create_probe(owner, status):
    email = f'b09-{uuid.uuid4().hex}@example.com'
    made = expect_status(owner.request('POST', '/users/invite', {
        'email': email, 'firstName': 'Invitation', 'lastName': 'Probe', 'role': 'BROKER',
    }), 201)['data']['user']
    if status != 'INVITED':
        # Existing code reset deliberately remains available to invited accounts.
        reset = Session(None)
        code = expect_status(reset.request('POST', '/auth/forgot-password', {'email': email}), 200)['data']['devCode']['code']
        expect_status(reset.request('POST', '/auth/forgot-password/verify', {'code': code}), 200)
        expect_status(reset.request('POST', '/auth/reset-password', {'newPassword': PASSWORD, 'confirmPassword': PASSWORD}), 200)
        if status == 'SUSPENDED':
            expect_status(owner.request('PATCH', f"/users/{made['id']}", {'status': status}), 200)
    return {**made, 'status': status}


# Newman can prepare Users probes through the unchanged code reset flow. It
# never needs to read the server log or return a link credential from an API.
SETUP = r'''
const b9Base = pm.variables.get('baseUrl');
const b9Headers = () => ({ 'Content-Type': 'application/json', 'X-CSRF-Token': pm.collectionVariables.get('csrfToken') });
async function b9Call(method, path, payload, wanted) {
  const reply = await pm.sendRequest({ url: b9Base + path, method, header: b9Headers(),
    ...(payload ? { body: { mode: 'raw', raw: JSON.stringify(payload) } } : {}) });
  pm.expect(reply.code, path).to.eql(wanted);
  return reply.json().data;
}
for (const b9State of ['INVITED', 'ACTIVE', 'SUSPENDED', 'FORCED']) {
  const b9Email = `b09-${b9State.toLowerCase()}-${Date.now()}@example.com`;
  const b9Made = await b9Call('POST', '/users/invite', { email: b9Email, firstName: 'Invitation', lastName: 'Probe', role: 'BROKER' }, 201);
  pm.collectionVariables.set(`b9${b9State}Id`, b9Made.user.id);
  pm.collectionVariables.set(`b9${b9State}Email`, b9Email);
  if (b9State !== 'INVITED') {
    const b9Reset = await b9Call('POST', '/auth/forgot-password', { email: b9Email }, 200);
    await b9Call('POST', '/auth/forgot-password/verify', { code: b9Reset.devCode.code }, 200);
    await b9Call('POST', '/auth/reset-password', { newPassword: 'ChangeMe123!', confirmPassword: 'ChangeMe123!' }, 200);
    if (b9State === 'SUSPENDED') await b9Call('PATCH', `/users/${b9Made.user.id}`, { status: 'SUSPENDED' }, 200);
  }
}
'''


def extend_users(owner, broker):
    probes = {state: create_probe(owner, 'ACTIVE' if state == 'FORCED' else state)
              for state in ['INVITED', 'ACTIVE', 'SUSPENDED', 'FORCED']}
    owner_id = expect_status(owner.request('GET', '/auth/me'), 200)['data']['id']
    requests = []
    def request(name, method, path, expected=200, who=None, payload=None, before=None, tests=None):
        who = who or owner
        result = who.request(method, path, payload)
        if name == 'PASSWORD_CHANGE_REQUIRED' and (result[1] or {}).get('code') != 'PASSWORD_CHANGE_REQUIRED':
            raise SystemExit('B9 probe did not reach the password-change boundary')
        response = example(f'{expected} · {name}', method, path, *result, payload)
        # Recorded examples contain actual IDs; the runnable request resolves
        # only this run's probe IDs, never a captured row.
        runtime_path = path
        for state, probe in probes.items():
            runtime_path = runtime_path.replace(probe['id'], '{{b9' + state + 'Id}}')
        runtime_path = runtime_path.replace(owner_id, '{{b9OwnerId}}')
        events = [status_test(expected, name)]
        if tests:
            events.append(script('test', tests))
        if before: events.insert(0, script('prerequest', before.splitlines()))
        item = {'name': f'{len(requests) + 10:02} · {name}', 'event': events,
                'request': {'method': method, 'header': WRITE_HEADERS, 'url': url(runtime_path)}, 'response': [response]}
        if payload is not None: item['request']['body'] = {'mode': 'raw', 'raw': json.dumps(payload, indent=2), 'options': {'raw': {'language': 'json'}}}
        requests.append(item)
        return item

    setup = SETUP + "\nconst b9Me = await b9Call('GET', '/auth/me', null, 200); pm.collectionVariables.set('b9OwnerId', b9Me.id);"
    request('Resend invitation', 'POST', f"/users/{probes['INVITED']['id']}/invitation/resend", before=setup)
    request('Resend active account refused', 'POST', f"/users/{probes['ACTIVE']['id']}/invitation/resend", 409)
    request('Send password reset', 'POST', f"/users/{probes['ACTIVE']['id']}/password-reset")
    request('Reset yourself refused', 'POST', f'/users/{owner_id}/password-reset', 400)
    # Mark the account switch so the shared folder login restores the owner
    # before the next admin request. Auth is documented only in its own folder.
    request('Reset without permission', 'POST', f"/users/{probes['ACTIVE']['id']}/password-reset", 403, who=broker,
      before="""const b9Reply = await pm.sendRequest({ url: pm.variables.get('baseUrl') + '/auth/login', method: 'POST',
      header: { 'Content-Type': 'application/json' }, body: { mode: 'raw', raw: JSON.stringify({ email: 'broker@example.com', password: 'ChangeMe123!' }) } });
      pm.expect(b9Reply.code).to.eql(200); pm.variables.set('_sessionAs', 'broker'); for (const b9Header of b9Reply.headers.all()) { const b9Match = b9Header.key.toLowerCase() === 'set-cookie' && /tj_csrf=([^;]+)/.exec(b9Header.value); if (b9Match) pm.collectionVariables.set('csrfToken', b9Match[1]); }""")
    for state in ['INVITED', 'SUSPENDED']:
        request(f'Reset {state.lower()} refused', 'POST', f"/users/{probes[state]['id']}/password-reset", 409)
    required = request('Require password change', 'POST', f"/users/{probes['FORCED']['id']}/require-password-change")
    anon = Session(None)
    for item in requests:
        if item['name'].endswith('Resend invitation'):
            suffix, target_id = 'invitation/resend', probes['INVITED']['id']
        elif item['name'].endswith('Send password reset'):
            suffix, target_id = 'password-reset', probes['ACTIVE']['id']
        elif item['name'].endswith('Require password change'):
            suffix, target_id = 'require-password-change', probes['ACTIVE']['id']
        else:
            continue
        path = f'/users/{target_id}/{suffix}'
        for code, title, session, error_path in [
            (401, 'No session', anon, path), (403, 'No permission', broker, path),
            (404, 'No such user', owner, f'/users/{MISSING}/{suffix}'),
            (400, 'Invalid UUID', owner, f'/users/not-a-uuid/{suffix}'),
        ]:
            item['response'].append(example(f'{code} · {title}', 'POST', error_path, *session.request('POST', error_path)))
    for code, title, target_id in [
        (400, 'Self', owner_id), (409, 'Invited', probes['INVITED']['id']), (409, 'Suspended', probes['SUSPENDED']['id']),
    ]:
        path = f'/users/{target_id}/require-password-change'
        required['response'].append(example(f'{code} · {title}', 'POST', path, *owner.request('POST', path)))
    forced = Session(None)
    expect_status(forced.request('POST', '/auth/login', {'email': probes['FORCED']['email'], 'password': PASSWORD}), 200)
    request('PASSWORD_CHANGE_REQUIRED', 'GET', '/users', 403, who=forced,
      before="""const b9Reply = await pm.sendRequest({ url: pm.variables.get('baseUrl') + '/auth/login', method: 'POST',
      header: { 'Content-Type': 'application/json' }, body: { mode: 'raw', raw: JSON.stringify({ email: pm.collectionVariables.get('b9FORCEDEmail'), password: 'ChangeMe123!' }) } });
      pm.expect(b9Reply.code).to.eql(200); pm.variables.set('_sessionAs', 'b09-forced');""",
      tests=["pm.test('password boundary code', () => pm.expect(pm.response.json().code).to.eql('PASSWORD_CHANGE_REQUIRED'));"])
    for state, probe in probes.items():
        if state == 'INVITED':
            request('Teardown — withdraw invitation', 'DELETE', f"/users/{probe['id']}/invitation")
        else:
            request(f'Teardown — suspend {state.lower()} probe', 'PATCH', f"/users/{probe['id']}", payload={'status': 'SUSPENDED'})
    return requests
