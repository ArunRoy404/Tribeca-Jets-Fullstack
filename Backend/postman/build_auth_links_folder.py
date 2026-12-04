#!/usr/bin/env python3
"""Capture B9 auth links in `01 · Auth`, leaving the rest of Auth intact.
DO NOT run against the desk API. Requires POSTMAN_BASE=http://localhost:4100/api,
MAIL_DRIVER=log, Redis db 1, the isolated Postman database, and POSTMAN_MAIL_LOG
pointing to the private output file of that API. Tokens are read from email
output, never exposed by an API or printed by this builder.

Runnable success requests require fresh invitationToken/resetToken supplied
from that log, with b9AuthInvitationId/b9AuthResetId for their example.com
probe accounts. The check precedes set; setting consumes each token. Supply
new tokens for each run. The final requests suspend both activated probes.
"""
from __future__ import annotations
import json
import pathlib
import uuid
from builder_common import BASE, PASSWORD, Session, WRITE_HEADERS, copy_folder_login, example, script, status_test, url
from collection_order import place_folder
from password_link_capture import log_position, read_link
from b09_security import expect_status

COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')


def main():
    if not BASE.startswith('http://localhost:4100/'):
        raise SystemExit('B9 captures require the isolated 4100 log-driver API')
    owner, anon = Session('admin@example.com'), Session(None)
    items, probes = [], []
    for kind, variable in [('INVITATION', 'invitationToken'), ('PASSWORD_LINK', 'resetToken')]:
        email = f'b09-auth-{uuid.uuid4().hex}@example.com'
        start = log_position()
        made = expect_status(owner.request('POST', '/users/invite', {
            'email': email, 'firstName': 'Sam', 'lastName': 'Link Probe', 'role': 'BROKER',
        }), 201)['data']['user']
        probes.append(made['id'])
        token = read_link(email, start)
        if kind == 'PASSWORD_LINK':
            expect_status(anon.request('POST', '/auth/set-password', {'token': token, 'password': PASSWORD}), 200)
            start = log_position()
            expect_status(owner.request('POST', f"/users/{made['id']}/password-reset"), 200)
            token = read_link(email, start)
        for path, payload, label in [
            ('/auth/set-password/check', {'token': token}, 'Check'),
            ('/auth/set-password', {'token': token, 'password': 'LinkSecret123!'}, 'Set'),
        ]:
            examples = []
            for wanted, actual_payload, suffix in [(400, {**payload, 'token': 'bad-token'}, 'Bad token'), (200, payload, 'Success')]:
                captured = anon.request('POST', path, actual_payload)
                saved_payload = {**actual_payload, 'token': '{{' + variable + '}}' if wanted == 200 else 'bad-token'}
                examples.append(example(f'{wanted} · {suffix}', 'POST', path, *captured, saved_payload))
            runtime = {**payload, 'token': '{{' + variable + '}}'}
            items.append({'name': f'{len(items)+1:02} · {label} {kind.lower()} link',
                          'event': [status_test(200, f'{label} password link')],
                          'request': {'method': 'POST', 'header': WRITE_HEADERS, 'url': url(path),
                                      'description': 'Token: single-use base64url string, 1–128 characters; supplied in the body only. '
                                                     'Password: 10–128 characters with uppercase, lowercase and a number. '
                                                     'Provide a fresh token from the isolated API log before each run.',
                                      'body': {'mode': 'raw', 'raw': json.dumps(runtime, indent=2), 'options': {'raw': {'language': 'json'}}}},
                          'response': examples})
    for index, user_id in enumerate(probes):
        result = owner.request('PATCH', f'/users/{user_id}', {'status': 'SUSPENDED'})
        response = example('200 · Suspended probe', 'PATCH', f'/users/{user_id}', *result, {'status': 'SUSPENDED'})
        runtime_id = 'b9AuthInvitationId' if index == 0 else 'b9AuthResetId'
        items.append({'name': f'{len(items)+1:02} · Teardown — suspend {runtime_id}',
                      'event': [status_test(200, 'Suspend consumed-link probe')],
                      'request': {'method': 'PATCH', 'header': WRITE_HEADERS, 'url': url('/users/{{' + runtime_id + '}}'),
                                  'body': {'mode': 'raw', 'raw': '{\n  "status": "SUSPENDED" // Close the example.com probe\n}', 'options': {'raw': {'language': 'json'}}}},
                      'response': [response]})
    collection = json.loads(COLLECTION.read_text())
    folder = {'name': '06 · Password links (B9)', 'item': items,
              'description': __doc__}
    copy_folder_login(collection, folder)
    auth = next(item for item in collection['item'] if item['name'].startswith('01 ·'))
    auth['item'] = [item for item in auth['item'] if not item['name'].startswith('06 · Password links')]
    auth['item'].append(folder)
    place_folder(collection, auth)
    COLLECTION.write_text(json.dumps(collection, indent=2) + '\n')
    print('Captured B9 password-link examples; all capture probes suspended. Run rewrite_body_comments.py from postman/.')


if __name__ == '__main__':
    main()
