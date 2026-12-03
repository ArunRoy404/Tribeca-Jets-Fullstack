#!/usr/bin/env python3
"""
Re-captures every example in the `03 · Clients` folder from a live API.

Run the backend first:

    npm run start:dev
    python3 postman/recapture_clients_examples.py

Why this exists rather than a full builder: the folder's *requests* — bodies,
query parameters, descriptions — are current and hand-tuned. Only its stored
responses had gone stale, and by more than one field. They were captured before
`homeAirport` became a relation (they still show it as the bare string "KOPF"),
before `status`, `priority` and the follow-up columns existed, and before the
archive actor fields were added. They also documented `notes` and `preferences`,
which the service had since stopped selecting — so the collection was right and
the API was wrong, which is exactly the way round that goes unnoticed.

So this script replays each request and replaces the examples in place. Every
example is captured, never typed.

Re-runnable: the probe client it creates is archived at the end, so running it
twice does not add rows to the working directory.
"""

from __future__ import annotations  # Python 3.9 reads the `str | None` hints

import json
import re
import pathlib
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from urllib.parse import urlencode

# The shared, overridable address (POSTMAN_BASE) — never the mail-sending :4000 by default.
from builder_common import BASE, example, status_test, url  # noqa: E402
COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')
PASSWORD = 'ChangeMe123!'
UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'


class Session:
    """A cookie-backed caller, echoing the CSRF cookie the way the app does."""

    def __init__(self, email: str | None = None) -> None:
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar)
        )
        if email:
            self.request('POST', '/auth/login', {'email': email, 'password': PASSWORD})

    @property
    def csrf(self) -> str:
        for cookie in self.jar:
            if cookie.name == 'tj_csrf':
                return cookie.value or ''
        return ''

    def request(self, method: str, path: str, body=None, csrf: bool = True):
        """Returns (status, parsed body). Errors are captured, not raised."""
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(BASE + path, data=data, method=method)
        if data is not None:
            req.add_header('Content-Type', 'application/json')
        if csrf:
            req.add_header('X-CSRF-Token', self.csrf)
        try:
            with self.opener.open(req) as response:
                raw = response.read().decode()
                return response.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as error:
            raw = error.read().decode()
            try:
                return error.code, json.loads(raw)
            except json.JSONDecodeError:
                return error.code, raw


STATUS_TEXT = {200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request',
               401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 409: 'Conflict'}


def set_body(example: dict, status: int, body) -> dict:
    """Replaces one stored example's response, leaving its request alone."""
    expected = re.search(r'\b([1-5]\d{2})\b', example['name'])
    if expected and int(expected.group(1)) != status:
        raise AssertionError(f"{example['name']}: expected {expected.group(1)}, received {status}")
    example['code'] = status
    example['status'] = STATUS_TEXT[status]
    example['body'] = '' if body is None else json.dumps(body, indent=2, ensure_ascii=False)
    return example


def main() -> None:
    owner = Session('admin@example.com')
    broker = Session('broker@example.com')
    anon = Session()
    partner = Session('agent@example.com')

    collection = json.loads(COLLECTION.read_text())
    folder = next(f for f in collection['item'] if f['name'].startswith('03 · Clients'))
    by_name = {r['name']: r for r in folder['item']}

    # B4 adds the paginated saved-passenger read before the final teardown.
    teardown_request = next(item for item in folder['item'] if 'Teardown' in item['name'])
    teardown_request['name'] = '12 · Teardown — archive the probe'
    by_name = {r['name']: r for r in folder['item']}

    # B3 adds a final teardown request. The older restore test must no longer
    # archive the probe or clear its id before that request can use it.
    by_name['09 · Restore several clients']['event'] = [{
        'listen': 'test', 'script': {'type': 'text/javascript', 'exec': [
            "pm.test('restored', () => pm.response.to.have.status(200));",
        ]},
    }]

    def examples(request_name: str) -> dict:
        return {e['name']: e for e in by_name[request_name]['response']}

    status, available = owner.request('GET', '/clients?limit=1')
    if status != 200 or not available['data']:
        raise SystemExit('A live client is required for the full-name example')
    client = available['data'][0]
    full_name = f"{client['firstName']} {client['lastName']}"
    path = '/clients?' + urlencode({'search': full_name})
    status, matches = owner.request('GET', path)
    full_name_example = example('200 · Full name', 'GET', path, status, matches)
    if not any(row['id'] == client['id'] for row in matches['data']):
        raise SystemExit('The full-name search did not return the live client')
    responses = by_name['01 · List clients']['response']
    responses[:] = [item for item in responses if item['name'] != full_name_example['name']]
    responses.append(full_name_example)

    # A probe of our own, so no seeded client is mutated to make a screenshot.
    created_status, created = owner.request('POST', '/clients', {
        'firstName': 'Postman',
        'lastName': 'Probe',
        'type': 'DIRECT',
        'status': 'LEAD',
        'email': 'postman.probe@example.com',
        'phone': '+1 555 0100',
        'leadSource': 'OTHER',
        'leadSourceOther': 'Aviation conference',
        'leadStage': 'NEW',
        'priority': 'MEDIUM',
        'notes': 'Created by the Postman example capture script.',
        'preferences': {'catering': 'None requested'},
        'labels': ['Probe'],
    })
    probe_id = created['data']['id']
    print(f'probe client {probe_id} ({created_status})')

    captured = 1

    # 01 · List clients
    ex = examples('01 · List clients')
    captured += bool(set_body(ex['200 · Page of clients'], *owner.request('GET', '/clients?page=1&limit=2')))
    captured += bool(set_body(ex['400 · Unsortable column'], *owner.request('GET', '/clients?sortBy=notAColumn')))
    captured += bool(set_body(ex['401 · Not signed in'], *anon.request('GET', '/clients')))

    # B12a: real referred-client filter, under the same scoped list.
    list_request = by_name['01 · List clients']
    referred_path = '/clients?referred=true'
    referred_example = example('200 · Referred clients', 'GET', referred_path, *owner.request('GET', referred_path))
    list_request['response'] = [r for r in list_request['response'] if r['name'] != referred_example['name']] + [referred_example]
    params = list_request['request']['url'].setdefault('query', [])
    for param in [{'key': 'referred', 'value': 'true', 'disabled': True, 'description': 'Optional true/false; omitted by default. REFERRAL clients with a referrer on file, scoped as always.'}, {'key': 'referredByUserId', 'value': '', 'disabled': True, 'description': 'Optional referrer UUID; omitted by default. Keeps the caller client reach.'}]:
        params[:] = [p for p in params if p['key'] != param['key']]
        params.append(param)

    # 02 · Client tiles
    ex = examples('02 · Client tiles')
    captured += bool(set_body(ex['200 · Tiles'], *owner.request('GET', '/clients/stats')))

    # 03 · Get client
    ex = examples('03 · Get client')
    captured += bool(set_body(ex['200 · Client record'], *owner.request('GET', f'/clients/{probe_id}')))
    captured += bool(set_body(ex['404 · Not found or out of scope'], *owner.request('GET', f'/clients/{UNKNOWN_ID}')))

    # Saved passengers are read-only. Capture every response from this run.
    # The 200 needs a manifest to show: a short-lived trip for the probe, with
    # one named passenger, archived again as soon as the page is captured.
    passenger_path = f'/clients/{probe_id}/passengers'
    airports = owner.request('GET', '/airports?limit=2')[1]['data']
    trip_status, trip = owner.request('POST', '/trips', {
        'clientId': probe_id,
        'legs': [{'originAirportId': airports[0]['id'], 'destinationAirportId': airports[1]['id'], 'departureDate': '2027-03-14'}],
        'passengers': [{'fullName': 'Jonathan Reed', 'dateOfBirth': '1978-03-14', 'passportNumber': 'X1234567', 'weightLb': 180}],
    })
    if trip_status != 201:
        raise SystemExit(f'saved-passenger trip was not created ({trip_status}): {trip}')
    saved_page = owner.request('GET', passenger_path)
    archived_status, _ = owner.request('DELETE', f"/trips/{trip['data']['id']}")
    if archived_status not in (200, 204):
        raise SystemExit(f'saved-passenger trip was not archived ({archived_status})')
    passenger_examples = [
        example('200 · Saved passengers', 'GET', passenger_path, *saved_page),
        example('401 · Not signed in', 'GET', passenger_path, *anon.request('GET', passenger_path)),
        example('403 · Referral agent is not staff', 'GET', passenger_path, *partner.request('GET', passenger_path)),
        example('404 · Client missing or outside scope', 'GET', f'/clients/{UNKNOWN_ID}/passengers',
                *owner.request('GET', f'/clients/{UNKNOWN_ID}/passengers')),
        example('400 · Page outside bounds', 'GET', passenger_path + '?page=0',
                *owner.request('GET', passenger_path + '?page=0')),
    ]
    passenger_request = {
        'name': '11 · Saved passengers',
        'event': [status_test(200, 'saved passengers are paginated')],
        'request': {
            'method': 'GET', 'header': [],
            'url': url('/clients/{{newClientId}}/passengers', [
                {'key': 'page', 'value': '1', 'description': 'Page, integer >= 1; default 1.'},
                {'key': 'limit', 'value': '10', 'description': 'Rows per page, integer 1-100; default 10.'},
                {'key': 'search', 'value': '', 'disabled': True, 'description': 'Optional trimmed full-name search, 1-200 characters; omitted by default.'},
            ]),
            'description': 'Open staff read, scoped first by the client and then the trips. Live trips and passengers only. De-duplicated by trimmed case-insensitive full name plus DOB; most recent trip values win (departure day, then booking date, deterministic ties). Returns name, DOB, last weight in lb, passportNumber and lastTripReference, all from the most recent trip (passport reuse decided by the developer, 29 Nov 2026). Fixed newest-trip order; sortBy/sortOrder are not accepted. Run on a new probe client the page is empty; the 200 example shows one passenger from a trip the capture created and archived.',
        },
        'response': passenger_examples,
    }
    folder['item'][:] = [item for item in folder['item'] if item['name'] != passenger_request['name']]
    folder['item'].insert(folder['item'].index(teardown_request), passenger_request)

    # 04 · Create client — the probe's own creation, plus the ways it fails.
    ex = examples('04 · Create client')
    captured += bool(set_body(ex['201 · Created'], created_status, created))
    captured += bool(set_body(ex['400 · Validation failed'], *owner.request('POST', '/clients', {'firstName': '', 'lastName': ''})))
    captured += bool(set_body(ex['403 · Missing X-CSRF-Token'], *owner.request('POST', '/clients', {'firstName': 'No', 'lastName': 'Csrf'}, csrf=False)))
    captured += bool(set_body(ex['401 · Not signed in'], *anon.request('POST', '/clients', {'firstName': 'Not', 'lastName': 'SignedIn'})))

    invalid_source = {'firstName': 'Postman', 'lastName': 'Probe', 'leadSource': 'OTHER'}
    source_responses = by_name['04 · Create client']['response']
    source_responses[:] = [row for row in source_responses if row['name'] != '400 · Describe the source']
    source_example = example('400 · Describe the source', 'POST', '/clients',
                             *owner.request('POST', '/clients', invalid_source), req_body=invalid_source)
    source_responses.append(source_example)
    by_name['10 · 400 · Describe the source']['response'] = [source_example]
    by_name['10 · 400 · Describe the source']['request']['description'] = (
        'OTHER requires leadSourceOther. No query parameters.')

    # 05 · Update client — notes and preferences round-trip, which is the whole
    # reason this re-capture was needed.
    ex = examples('05 · Update client')
    captured += bool(set_body(ex['200 · Updated'], *owner.request('PATCH', f'/clients/{probe_id}', {
        'leadStage': 'CONTACTED',
        'priority': 'HIGH',
        'notes': 'Called back; wants KTEB to KMIA in November.',
        'preferences': {'catering': 'None requested', 'preferredAirports': ['KTEB', 'KMIA']},
    })))
    captured += bool(set_body(ex['404 · Not found or out of scope'], *owner.request('PATCH', f'/clients/{UNKNOWN_ID}', {'priority': 'LOW'})))

    # 08 · Remove several clients — captured before the single delete so the
    # probe is still live for it.
    ex = examples('08 · Remove several clients (soft)')
    captured += bool(set_body(ex['200 · Removed'], *owner.request('POST', '/clients/bulk-delete', {'ids': [probe_id]})))
    captured += bool(set_body(ex['200 · Already removed (partial)'], *owner.request('POST', '/clients/bulk-delete', {'ids': [probe_id]})))
    captured += bool(set_body(ex['400 · Nothing selected'], *owner.request('POST', '/clients/bulk-delete', {'ids': []})))
    captured += bool(set_body(ex['403 · Brokers cannot remove clients'], *broker.request('POST', '/clients/bulk-delete', {'ids': [probe_id]})))

    # 09 · Restore several clients
    ex = examples('09 · Restore several clients')
    captured += bool(set_body(ex['200 · Restored'], *owner.request('POST', '/clients/bulk-restore', {'ids': [probe_id]})))
    captured += bool(set_body(ex['200 · Already live (partial)'], *owner.request('POST', '/clients/bulk-restore', {'ids': [probe_id]})))

    # 06 · Delete client (soft)
    ex = examples('06 · Delete client (soft)')
    captured += bool(set_body(ex['403 · Broker lacks permission'], *broker.request('DELETE', f'/clients/{probe_id}')))
    captured += bool(set_body(ex['404 · Not found'], *owner.request('DELETE', f'/clients/{UNKNOWN_ID}')))
    delete_status, delete_body = owner.request('DELETE', f'/clients/{probe_id}')
    deleted_example = ex.get('204 · Deleted') or ex.get('200 · Deleted')
    if delete_status != 204:
        raise AssertionError(f'Delete expected 204, received {delete_status}')
    deleted_example['name'] = '204 · Deleted'
    captured += bool(set_body(deleted_example, delete_status, delete_body))

    # 07 · Restore client
    ex = examples('07 · Restore client')
    captured += bool(set_body(ex['200 · Restored'], *owner.request('POST', f'/clients/{probe_id}/restore')))

    # Teardown. There is no hard delete in this system by design, so the run
    # cannot erase its own row; archiving it is the best available end state.
    teardown = by_name['12 · Teardown — archive the probe']
    teardown['response'] = [example('204 · Archived', 'DELETE', f'/clients/{probe_id}',
                                     *owner.request('DELETE', f'/clients/{probe_id}'))]
    teardown['request']['description'] = (
        'Archives this run\'s probe in its own last request. No query parameters.')
    teardown['event'] = [{
        'listen': 'test', 'script': {'type': 'text/javascript', 'exec': [
            "pm.test('archived', () => pm.response.to.have.status(204));",
            "pm.collectionVariables.set('newClientId', '');",
        ]},
    }]
    print(f'probe {probe_id} archived')

    COLLECTION.write_text(json.dumps(collection, indent=2) + '\n')
    print(f'recaptured {sum(len(r["response"]) for r in folder["item"])} examples in {folder["name"]}')


if __name__ == '__main__':
    main()
