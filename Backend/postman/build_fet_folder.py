#!/usr/bin/env python3
"""B12a live-capturing builder. WRITTEN ONLY in this batch; do not execute until migration/deploy.
Requires POSTMAN_BASE=http://localhost:4100/api, MAIL_DRIVER=log, isolated Redis and tribeca_postman.
The folder owns its probe client, invoice, payments and Accountant; teardown withdraws/suspends them.
Reported snapshots survive withdrawal by design, with refund adjustments and exemption.
"""
from __future__ import annotations
import json
import os
import pathlib
import uuid
import re
from urllib.parse import urlencode
from builder_common import (Session, BASE, PASSWORD, WRITE_HEADERS, MISSING, example, url,
                            status_test, script, sign_in_as, ensure_variables, copy_folder_login)
from collection_order import place_folder

COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')


def commented_body(body):
    docs = {'amount': 'Required money, cents only; amount actually paid for IRS payments (may differ from entry FET).', 'entryIds': 'Required unique live non-exempt UUIDs, 1?100, not already paid to IRS; reported or unreported.', 'paidAt': 'Required YYYY-MM-DD calendar date.', 'effectiveDate': 'Required YYYY-MM-DD correction date.', 'kind': 'AMOUNT | REFUND | PAYMENT_DATE | EXEMPT | REOPEN | NOTE, case sensitive.', 'reason': 'Required reason, 1?500 characters.', 'role': 'ACCOUNTANT is FET-only; default grants VIEW, PAY, EXPORT; EDIT/SEND optional.', 'clientId': 'Client UUID, validated in caller reach.', 'chargeFet': 'Tripless invoice only; true copies company rate, omitted defaults false.', 'method': 'WIRE_TRANSFER | ACH | CHECK | ZELLE | CREDIT_CARD | OTHER.', 'status': 'Invoice DRAFT | SENT; user ACTIVE | SUSPENDED, case sensitive.', 'description': 'Required on a tripless invoice, 1?300 characters.', 'exempt': 'Boolean; true requires an exemption reason.', 'exemptReason': 'Required when exempt; 1?300 characters.', 'note': 'Required manual reporting note, 1?500 characters; sends no email.', 'reference': 'Optional IRS/bank reference, at most 100 characters.', 'notes': 'Optional notes, at most 5000 characters.', 'fetDelta': 'Optional signed money correction, cents only.', 'taxableDelta': 'Optional signed taxable correction, cents only.', 'leadSource': 'REFERRAL (case sensitive).', 'referredByName': 'Optional typed referrer, at most 200 characters; do not also supply referredByUserId.'}
    lines = []
    for line in json.dumps(body, indent=2).splitlines():
        match = re.match(r'\s*"([^"]+)":', line)
        lines.append(line + (' // ' + docs.get(match.group(1), 'Required field; validated by this endpoint.') if match else ''))
    return '\n'.join(lines)


def main():
    if not os.environ.get('POSTMAN_BASE') or ':4100/' not in BASE:
        raise SystemExit('Explicit isolated POSTMAN_BASE on port 4100 is required.')
    collection = json.loads(COLLECTION.read_text(encoding='utf-8'))
    owner, broker, anonymous = Session('admin@example.com'), Session('broker@example.com'), Session(None)
    variables = {'fetProbeEmail': f'fet-{uuid.uuid4().hex}@example.com'}
    items = []

    def resolve(value):
        raw = json.dumps(value)
        for key, val in variables.items():
            raw = raw.replace('{{' + key + '}}', str(val))
        return json.loads(raw)

    def add(label, method, path, expected=200, body=None, save=None, session=None, pre=None, tests=None, query=None):
        actual_path = resolve(path)
        if query:
            actual_path += "?" + urlencode({q["key"]: resolve(q["value"]) for q in query if not q.get("disabled")})
        response = (session or owner).request(method, actual_path, resolve(body) if body is not None else None)
        captured = example(f'{expected} · {label}', method, actual_path, *response, req_body=resolve(body) if body else None)
        request = {'method': method, 'header': WRITE_HEADERS if method != 'GET' else [],
                   'url': url(path, query), 'description': label}
        if body is not None:
            request['body'] = {'mode': 'raw', 'raw': commented_body(body), 'options': {'raw': {'language': 'json'}}}
        events = [status_test(expected, label)]
        lines = []
        if save:
            key, expression = save
            result = response[1]['data']
            for part in expression.split('.'):
                result = result[int(part)] if part.isdigit() else result[part]
            variables[key] = result
            js = ''.join(('[' + part + ']') if part.isdigit() else ('.' + part) for part in expression.split('.'))
            lines.append(f"pm.collectionVariables.set('{key}', pm.response.json().data{js});")
        if tests:
            lines.extend(tests)
        if lines:
            events.append(script('test', lines))
        if pre:
            events.append(script('prerequest', pre))
        items.append({'name': f'{len(items)+1:02d} · {label}', 'request': request, 'response': [captured], 'event': events})
        return response

    add('Create probe client', 'POST', '/clients', 201, {'firstName': 'FET', 'lastName': 'Probe', 'leadSource': 'REFERRAL', 'referredByName': 'Example referral'}, save=('fetClientId', 'id'),
        pre=["pm.collectionVariables.set('fetProbeEmail', 'fet-' + pm.variables.replaceIn('{{$guid}}') + '@example.com');"])
    add('Create standalone FET invoice', 'POST', '/receivables', 201, {'clientId': '{{fetClientId}}', 'description': 'FET allocation probe', 'amount': 10000, 'chargeFet': True, 'status': 'SENT'}, save=('fetInvoiceId', 'id'))
    add('Record own client payment', 'POST', '/receivables/{{fetInvoiceId}}/payments', 201, {'amount': 5375, 'paidAt': '2026-11-01', 'method': 'WIRE_TRANSFER'}, save=('fetPaymentId', 'payments.0.id'))
    # GET detail’s payments property is a ledger; the list endpoint finds the new FET entry itself.
    add('List entries', 'GET', '/fet/entries', save=('fetEntryId', '0.id'), query=[
        {'key': 'clientId', 'value': '{{fetClientId}}', 'description': 'Optional client UUID; requires CLIENTS VIEW.'},
        {'key': 'page', 'value': '1', 'description': 'Default 1; integer >=1.'},
        {'key': 'limit', 'value': '10', 'description': 'Default 10; 1–100.'},
        *[{'key': key, 'value': value, 'disabled': True, 'description': description} for key, value, description in [
            ('dateField', 'paidAt', 'paidAt (default) | dueDate, case sensitive.'), ('from', '2026-11-01', 'Optional YYYY-MM-DD inclusive start.'), ('to', '2026-11-30', 'Optional YYYY-MM-DD inclusive end.'),
            ('brokerId', '', 'Optional broker UUID; CLIENTS VIEW.'), ('stage', 'READY', 'UPCOMING | DUE_SOON | READY | SENT | EXEMPT; optional computed state.'),
            ('reported', 'false', 'true | false; omitted means all.'), ('paidToIrs', 'false', 'true | false; omitted means all.'), ('exempt', 'false', 'true | false; omitted means all.'), ('archived', 'false', 'true | false, default false.'),
            ('sortBy', 'createdAt', 'createdAt (default) | paidAt | dueDate | fetAmount.'), ('sortOrder', 'desc', 'asc | desc (default).'), ('search', '', 'Optional invoice reference or notes, max 200 characters.')]]] )
    add('Summary', 'GET', '/fet/summary', query=[{'key': 'period', 'value': 'quarter', 'description': 'month (default) | quarter; counted by payment date.'}])
    add('Entry detail', 'GET', '/fet/entries/{{fetEntryId}}')
    add('Mark exempt', 'PATCH', '/fet/entries/{{fetEntryId}}', body={'exempt': True, 'exemptReason': 'Probe exemption'})
    add('Remove exemption', 'PATCH', '/fet/entries/{{fetEntryId}}', body={'exempt': False})
    add('Mark reported manually', 'POST', '/fet/entries/{{fetEntryId}}/reported', body={'note': 'Reported outside system, probe'})
    add('Correction', 'POST', '/fet/entries/{{fetEntryId}}/adjustments', 201, {'kind': 'NOTE', 'effectiveDate': '2026-11-02', 'reason': 'Probe snapshot correction'})
    add('Mark paid to IRS', 'POST', '/fet/irs-payments', 201, {'entryIds': ['{{fetEntryId}}'], 'paidAt': '2026-11-15', 'amount': 400, 'reference': 'EXAMPLE-FET'}, save=('fetIrsId', 'id'))
    add('IRS payment detail and difference', 'GET', '/fet/irs-payments/{{fetIrsId}}')
    add('IRS payment history', 'GET', '/fet/irs-payments')
    add('Archive IRS payment', 'DELETE', '/fet/irs-payments/{{fetIrsId}}')
    add('Restore IRS payment', 'POST', '/fet/irs-payments/{{fetIrsId}}/restore')
    add('Broker cannot open FET', 'GET', '/fet/entries', 403, session=broker, pre=sign_in_as('brokerEmail', 'fet-broker'))
    add('Unauthenticated read', 'GET', '/fet/entries', 401, session=anonymous, pre=["pm.sendRequest({url: pm.variables.get('baseUrl') + '/auth/logout', method: 'POST', header: {'X-CSRF-Token': pm.collectionVariables.get('csrfToken')}}, () => pm.variables.unset('_sessionAs'));"])
    add('Unknown entry', 'GET', '/fet/entries/' + MISSING, 404)
    add('Invalid sort', 'GET', '/fet/entries', 400, query=[{'key': 'sortBy', 'value': 'clientName', 'description': 'Intentionally invalid; only createdAt, paidAt, dueDate, fetAmount are accepted.'}])
    add('Reported snapshot cannot be edited', 'PATCH', '/fet/entries/{{fetEntryId}}', 409, {'notes': 'Cannot rewrite history'})
    add('Invite own Accountant probe', 'POST', '/users/invite', 201, {'email': '{{fetProbeEmail}}', 'firstName': 'FET', 'lastName': 'Accountant', 'role': 'ACCOUNTANT'}, save=('fetAccountantId', 'user.id'))
    reset = Session(None)
    add('Request probe password reset (log driver only)', 'POST', '/auth/forgot-password', body={'email': '{{fetProbeEmail}}'}, save=('fetResetCode', 'devCode.code'), session=reset)
    add('Verify probe reset code', 'POST', '/auth/forgot-password/verify', body={'code': '{{fetResetCode}}'}, session=reset)
    add('Set probe password', 'POST', '/auth/reset-password', body={'newPassword': PASSWORD, 'confirmPassword': PASSWORD}, session=reset, tests=["pm.variables.unset('_sessionAs');"])
    accountant = Session(variables['fetProbeEmail'])
    add('Accountant cannot read clients', 'GET', '/clients', 403, session=accountant, pre=sign_in_as('fetProbeEmail', 'fet-accountant'))
    add('Accountant reads FET without names', 'GET', '/fet/entries', session=accountant, pre=sign_in_as('fetProbeEmail', 'fet-accountant'), tests=["pm.test('No client relation', () => pm.response.json().data.forEach(row => pm.expect(row).not.to.have.property('client')));"])
    add('Referred clients', 'GET', '/clients', query=[{'key': 'referred', 'value': 'true', 'description': 'Optional true/false; default omitted. REFERRAL clients with a referrer on file, in client scope.'}])
    add('Teardown — archive IRS probe', 'DELETE', '/fet/irs-payments/{{fetIrsId}}')
    add('Teardown — exempt retained reported snapshot', 'POST', '/fet/entries/{{fetEntryId}}/adjustments', 201, {'kind': 'EXEMPT', 'effectiveDate': '2026-11-15', 'reason': 'Postman teardown; retain reported snapshot'})
    add('Teardown — withdraw probe client payment', 'DELETE', '/receivables/{{fetInvoiceId}}/payments/{{fetPaymentId}}')
    add('Teardown — archive probe invoice', 'DELETE', '/receivables/{{fetInvoiceId}}', 204)
    add('Teardown — suspend probe Accountant', 'PATCH', '/users/{{fetAccountantId}}', body={'status': 'SUSPENDED'})
    add('Teardown — archive probe client', 'DELETE', '/clients/{{fetClientId}}', 204)
    folder = {'name': '35 · FET Accounting', 'item': items, 'description': 'FET snapshots, independent reporting/IRS statuses, corrections and Accountant confinement. All probes are owned by this folder.'}
    copy_folder_login(collection, folder)
    ensure_variables(collection, {'ownerEmail': 'admin@example.com', 'brokerEmail': 'broker@example.com', 'password': PASSWORD, **{k: '' for k in variables}})
    place_folder(collection, folder)
    COLLECTION.write_text(json.dumps(collection, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
