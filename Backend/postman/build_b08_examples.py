#!/usr/bin/env python3
"""Run AFTER the normal Clients, Charter Rates, Trips, Itineraries and Settings builders.
B8 supplemental live captures and request documentation. Not run during implementation.
Requires an isolated log-mail API and Postman database. Never fabricates a response.
The limited broker fixture is suspended at teardown (users cannot be archived).
"""
from __future__ import annotations
import json
import pathlib
import uuid
from builder_common import BASE, PASSWORD, Session, example
COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')

def checked(session, method, path, payload, code):
    status, body = session.request(method, path, payload)
    if status != code:
        raise AssertionError(f'{method} {path}: expected {code}, received {status}')
    return body['data'] if body else None

def add_example(request, label, session, method, path, payload):
    response = example(label, method, path, *session.request(method, path, payload), req_body=payload)
    request['response'] = [r for r in request.get('response', []) if r['name'] != label] + [response]

def document(folder, method, prefix, comment):
    for item in folder['item']:
        req = item.get('request', {})
        if req.get('method') == method and req.get('url', {}).get('raw', '').split('?')[0].startswith('{{baseUrl}}' + prefix):
            body = req.get('body', {})
            raw = body.get('raw', '')
            if raw.lstrip().startswith('{') and comment not in raw:
                pos = raw.index('{') + 1
                body['raw'] = raw[:pos] + '\n' + comment + raw[pos:]

def main():
    if not BASE.startswith('http://localhost:4100/'):
        raise SystemExit('Set POSTMAN_BASE to the isolated log-mail API on localhost:4100.')
    owner = Session('admin@example.com')
    collection = json.loads(COLLECTION.read_text())
    folders = {f['name'].split(' ')[0]: f for f in collection['item']}
    def find(serial, phrase):
        return next(r for r in folders[serial]['item'] if phrase in r['name'])
    client = trip = itinerary = actor = None
    try:
        # Wrong referrer fields fail before creating anything.
        add_example(find('03', 'Create client'), '400 · Both referrer fields', owner, 'POST', '/clients',
                    {'firstName': 'Refused', 'lastName': 'Probe', 'leadSource': 'REFERRAL', 'referredByUserId': str(uuid.uuid4()), 'referredByName': 'Typed name'})
        airports = owner.request('GET', '/airports?limit=2')[1]['data']
        a, b = airports[0]['id'], airports[1]['id']
        add_example(find('14', 'Estimate a route'), '400 · Per day without days', owner, 'POST', '/charter-rates/estimate',
                    {'originAirportId': a, 'destinationAirportId': b, 'minimum': {'mode': 'PER_DAY'}})
        actor_email = 'probe-b08-' + uuid.uuid4().hex + '@example.com'
        actor = checked(owner, 'POST', '/users/invite', {'firstName': 'B8', 'lastName': 'Probe', 'email': actor_email, 'password': PASSWORD,
            'role': 'BROKER', 'permissions': {'TRIPS': ['VIEW'], 'ITINERARIES': ['VIEW', 'CREATE', 'EDIT']}}, 201)
        limited = Session(actor_email)  # Own itinerary permission, deliberately no Trips · Edit.
        client = checked(owner, 'POST', '/clients', {'firstName': 'B8', 'lastName': 'Probe', 'assignedBrokerId': actor['id']}, 201)
        trip = checked(owner, 'POST', '/trips', {'clientId': client['id'], 'assignedBrokerId': actor['id'], 'type': 'ONE_WAY', 'status': 'BOOKED',
            'legs': [{'originAirportId': a, 'destinationAirportId': b}]}, 201)
        itinerary = checked(owner, 'POST', '/itineraries', {'tripId': trip['id']}, 201)
        legs = [{'id': trip['legs'][0]['id'], 'originAirportId': a, 'destinationAirportId': b, 'departureFboId': None, 'arrivalFboId': None}]
        update_request = next(r for r in folders['22']['item'] if r.get('request', {}).get('method') == 'PATCH')
        add_example(update_request, '403 · No trip edit', limited, 'PATCH', '/itineraries/' + itinerary['id'], {'legs': legs})
        add_example(update_request, '200 · Trip leg FBOs updated', owner, 'PATCH', '/itineraries/' + itinerary['id'], {'legs': legs})
        for method in ('POST', 'PATCH'):
            document(folders['03'], method, '/clients', '  // "referredByUserId": optional · UUID of a live referral agent or broker; REFERRAL source only; omit on create, null clears on edit\n  // "referredByName": optional · string max 200; choose person OR typed name; REFERRAL source only; omit on create, null clears on edit\n')
            document(folders['22'], method, '/itineraries', '  // "legs": optional · [{ id, originAirportId, destinationAirportId, departureFboId?, arrivalFboId? }]; only this trip’s live leg ids; requires TRIPS · EDIT; absent FBO keeps, null clears\n')
            document(folders['15'], method, '/trips', '  // Each leg accepts departureFboId / arrivalFboId: optional UUID at its airport; absent keeps, null clears; changing airport without an FBO clears that side\n')
        document(folders['30'], 'PATCH', '/settings', '  // "notifications": { "notificationEmailsEnabled": true } · optional boolean, default true; bell always on; security and composed emails unaffected\n')
    finally:
        for kind, row in [('itineraries', itinerary), ('trips', trip), ('clients', client)]:
            if row:
                checked(owner, 'DELETE', '/' + kind + '/' + row['id'], None, 204)
        if actor:
            checked(owner, 'PATCH', '/users/' + actor['id'], {'status': 'SUSPENDED'}, 200)
    COLLECTION.write_text(json.dumps(collection, indent=2) + '\n')

if __name__ == '__main__':
    main()
