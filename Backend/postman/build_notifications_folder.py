#!/usr/bin/env python3
"""
Builds `33 · Notifications` (Feedback B7), capturing every example from a live API.

    POSTMAN_BASE=http://localhost:4100/api python3 postman/build_notifications_folder.py
    cd postman && python3 rewrite_body_comments.py

Capture on the log-driver API: a booking emails every Admin and Super Admin,
and on that API the emails are printed, delivered to nobody.

The folder books one trip as the seeded broker — the event that notifies the
owner — reads and marks the owner's own notifications, and archives the trip
in its own last request.
"""

from __future__ import annotations

import json
import pathlib

from builder_common import (
    MISSING, WRITE_HEADERS, Session, copy_folder_login, ensure_variables, example, script, sign_in_as,
    status_test, url,
)
from collection_order import place_folder

COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')

BOOK_BODY = """{
  "clientId": "{{notifyClientId}}",                   // a client the broker can see
  "type": "ONE_WAY",                                   // ONE_WAY | ROUND_TRIP | MULTI_LEG
  "status": "BOOKED",                                  // the booking every administrator is told about
  "legs": [
    { "originAirportId": "{{notifyOriginId}}", "destinationAirportId": "{{notifyDestinationId}}", "departureDate": "2026-12-18" }
  ]
}"""

LIST_QUERY = [
    {'key': 'page', 'value': '1', 'description': 'optional · integer ≥ 1. Default 1.'},
    {'key': 'limit', 'value': '10', 'description': 'optional · integer 1-100. Default 10.'},
    {'key': 'sortBy', 'value': 'createdAt', 'disabled': True, 'description': 'optional · createdAt (the only value). Default createdAt.'},
    {'key': 'sortOrder', 'value': 'desc', 'disabled': True, 'description': 'optional · asc | desc. Default desc (newest first).'},
    {'key': 'unread', 'value': 'true', 'disabled': True,
     'description': 'optional · true (only unread) | false (only read). Default: both. No other parameter is accepted (400).'},
]


def build(owner: Session, broker: Session, anonymous: Session) -> dict:
    cap = {}
    airports = owner.request('GET', '/airports?limit=2')[1]['data']
    client_id = broker.request('GET', '/clients?limit=1')[1]['data'][0]['id']
    owner.request('POST', '/notifications/read-all')
    book = {
        'clientId': client_id, 'type': 'ONE_WAY', 'status': 'BOOKED',
        'legs': [{'originAirportId': airports[0]['id'], 'destinationAirportId': airports[1]['id'], 'departureDate': '2026-12-18'}],
    }
    cap['book'] = broker.request('POST', '/trips', book)
    trip_id = cap['book'][1]['data']['id']
    try:
        cap['list'] = owner.request('GET', '/notifications?limit=3')
        cap['list_unread'] = owner.request('GET', '/notifications?unread=true&limit=3')
        cap['list_400'] = owner.request('GET', '/notifications?search=TJ')
        cap['list_401'] = anonymous.request('GET', '/notifications')
        cap['count'] = owner.request('GET', '/notifications/unread-count')
        notice = next(n for n in cap['list_unread'][1]['data'] if n['link'] == f'/dashboard/trips/{trip_id}')
        cap['read'] = owner.request('POST', f"/notifications/{notice['id']}/read")
        cap['read_404'] = owner.request('POST', f'/notifications/{MISSING}/read')
        cap['read_all'] = owner.request('POST', '/notifications/read-all')
    finally:
        cap['teardown'] = owner.request('DELETE', f'/trips/{trip_id}')

    lookup_airports = script('test', [
        "pm.test('200 OK', () => pm.response.to.have.status(200));",
        'const airports = pm.response.json().data;',
        "pm.collectionVariables.set('notifyOriginId', airports[0].id);",
        "pm.collectionVariables.set('notifyDestinationId', airports[1].id);",
    ])
    lookup_client = script('test', [
        "pm.test('200 OK', () => pm.response.to.have.status(200));",
        "pm.collectionVariables.set('notifyClientId', pm.response.json().data[0].id);",
    ])
    save_trip = script('test', [
        "pm.test('201 Created', () => pm.response.to.have.status(201));",
        "pm.collectionVariables.set('notifyTripId', pm.response.json().data.id);",
    ])
    save_notice = script('test', [
        "pm.test('200 OK', () => pm.response.to.have.status(200));",
        "const trip = pm.collectionVariables.get('notifyTripId');",
        "const notice = pm.response.json().data.find((n) => n.link === '/dashboard/trips/' + trip);",
        "pm.test('the booking is in the owner\\'s bell', () => pm.expect(notice, 'notification for the booking').to.be.an('object'));",
        "if (notice) { pm.collectionVariables.set('notificationId', notice.id); }",
    ])

    items = [
        {
            'name': '01 · Setup — two airports',
            'event': [lookup_airports],
            'request': {'method': 'GET', 'header': [], 'url': url('/airports', [{'key': 'limit', 'value': '2', 'description': 'optional.'}]),
                        'description': 'Finds the route the booking below flies.'},
            'response': [],
        },
        {
            'name': '02 · Setup — a client the broker can see',
            'event': [script('prerequest', sign_in_as('brokerEmail', 'broker')), lookup_client],
            'request': {'method': 'GET', 'header': [], 'url': url('/clients', [{'key': 'limit', 'value': '1', 'description': 'optional.'}]),
                        'description': 'As the broker: a client within their reach, for their booking.'},
            'response': [],
        },
        {
            'name': '03 · A broker books a trip',
            'event': [script('prerequest', sign_in_as('brokerEmail', 'broker')), save_trip],
            'request': {
                'method': 'POST', 'header': WRITE_HEADERS,
                'body': {'mode': 'raw', 'raw': BOOK_BODY, 'options': {'raw': {'language': 'json'}}},
                'url': url('/trips'),
                'description': (
                    'The event. Every booking — `POST /trips` or booking a quote — notifies every active Admin and '
                    'Super Admin except whoever booked it, in the bell and by email (R2-T5). An approver who was just '
                    'emailed "approval required" gets the bell only, not a second email.'),
            },
            'response': [example('201 · Booked (the administrators are notified)', 'POST', '/trips', *cap['book'], req_body=book)],
        },
        {
            'name': '04 · Your notifications',
            'event': [save_notice],
            'request': {
                'method': 'GET', 'header': [], 'url': url('/notifications', LIST_QUERY),
                'description': (
                    'Yours only, newest first: `kind` (TRIP_APPROVAL_REQUESTED | TRIP_APPROVAL_DECIDED | TRIP_ASSIGNED | TRIP_BOOKED | EMAIL_FAILED | FOLLOW_UP_DUE | INVOICE_DUE | INVOICE_OVERDUE | OPERATOR_BILL_DUE | OPERATOR_BILL_OVERDUE | QUOTE_EXPIRING | FLIGHT_STATUS), `title`, `body`, `link` (an app '
                    'path), `readAt` (null while unread), `createdAt`, `createdBy` (who caused it; null for the '
                    'system). No permission: every route acts on your own rows.'),
            },
            'response': [
                example('200 · Newest first', 'GET', '/notifications?limit=3', *cap['list']),
                example('400 · A parameter it does not take', 'GET', '/notifications?search=TJ', *cap['list_400']),
                example('401 · Not signed in', 'GET', '/notifications', *cap['list_401']),
            ],
        },
        {
            'name': '05 · Unread only',
            'event': [status_test(200, '200 OK')],
            'request': {
                'method': 'GET', 'header': [],
                'url': url('/notifications', [{**q, 'disabled': False} if q['key'] == 'unread' else q for q in LIST_QUERY]),
                'description': '`unread=true`: only the ones not yet read.',
            },
            'response': [example('200 · Unread', 'GET', '/notifications?unread=true&limit=3', *cap['list_unread'])],
        },
        {
            'name': '06 · How many are unread',
            'event': [status_test(200, '200 OK')],
            'request': {'method': 'GET', 'header': [], 'url': url('/notifications/unread-count'),
                        'description': '`{ unread }` — the number on the bell.'},
            'response': [example('200 · The bell\'s number', 'GET', '/notifications/unread-count', *cap['count'])],
        },
        {
            'name': '07 · Mark one read',
            'event': [status_test(200, '200 OK')],
            'request': {
                'method': 'POST', 'header': WRITE_HEADERS, 'url': url('/notifications/{{notificationId}}/read'),
                'description': 'Yours only — anyone else\'s, or one that does not exist, is a 404. Reading one already read changes nothing.',
            },
            'response': [
                example('200 · Read', 'POST', '/notifications/{id}/read', *cap['read']),
                example('404 · Not yours, or no such notification', 'POST', f'/notifications/{MISSING}/read', *cap['read_404']),
            ],
        },
        {
            'name': '08 · Mark all read',
            'event': [status_test(200, '200 OK')],
            'request': {'method': 'POST', 'header': WRITE_HEADERS, 'url': url('/notifications/read-all'),
                        'description': 'Every one of your unread notifications. `{ updated }` says how many changed.'},
            'response': [example('200 · All read', 'POST', '/notifications/read-all', *cap['read_all'])],
        },
        {
            'name': '09 · Teardown — archive the trip',
            'event': [script('test', ["pm.test('archived', () => pm.expect(pm.response.code).to.be.oneOf([200, 204]));"])],
            'request': {'method': 'DELETE', 'header': WRITE_HEADERS, 'url': url('/trips/{{notifyTripId}}'),
                        'description': 'Archives the trip this folder booked. Nothing is deleted.'},
            'response': [],
        },
    ]
    return {
        'name': '33 · Notifications',
        'description': (
            'Notifications (Feedback B7): your own bell. The system writes them — a booking tells every '
            'administrator, an undelivered email tells its sender — and emails each through the mail queue. '
            'Runs alone: it books one trip as the broker and archives it at the end.'),
        'item': items,
    }


def main() -> None:
    owner = Session('admin@example.com')
    broker = Session('broker@example.com')
    anonymous = Session(None)
    collection = json.loads(COLLECTION.read_text(encoding='utf-8'))
    folder = build(owner, broker, anonymous)
    copy_folder_login(collection, folder)
    place_folder(collection, folder)
    ensure_variables(collection, {'notifyClientId': '', 'notifyOriginId': '', 'notifyDestinationId': '',
                                  'notifyTripId': '', 'notificationId': ''})
    COLLECTION.write_text(json.dumps(collection, indent=2) + '\n', encoding='utf-8')
    print(f"wrote {folder['name']}: {len(folder['item'])} requests, "
          f"{sum(len(r['response']) for r in folder['item'])} examples")


if __name__ == '__main__':
    main()
