"""B11 probe sequence, written by both owning builders; never runs on import.
Every HTTP result is checked before becoming a captured example. The folder
executes the same sequence and finishes with explicit archive requests.
"""
import json
from builder_common import WRITE_HEADERS, example, script, status_test, url


def append_cases(owner, items):
    variables = {}
    made = []
    def request(label, method, path, body=None, expected=200, saves=None, pre=None):
        actual_path = path
        actual_body = json.dumps(body) if body is not None else None
        for key, value in variables.items():
            actual_path = actual_path.replace('{{' + key + '}}', value)
            if actual_body:
                actual_body = actual_body.replace('{{' + key + '}}', value)
        payload = json.loads(actual_body) if actual_body is not None else None
        captured = owner.request(method, actual_path, payload)
        response = example(f'{expected} · {label}', method, actual_path, *captured, req_body=payload)
        events = [status_test(expected, label)]
        if pre:
            events.insert(0, script('prerequest', pre))
        if saves:
            variables[saves] = captured[1]['data']['id']
            events.append(script('test', [f"pm.collectionVariables.set('{saves}', pm.response.json().data.id);"]))
        req = {'method': method, 'header': WRITE_HEADERS, 'url': url(path)}
        if body is not None:
            req['body'] = {'mode': 'raw', 'raw': json.dumps(body, indent=2), 'options': {'raw': {'language': 'json'}}}
        items.append({'name': f'{len(items)+1:02} · B11 {label}', 'event': events, 'request': req, 'response': [response]})

    # The probe owns its client, trip, invoices and ledger. No desk money is edited.
    airports = owner.request('GET', '/airports?limit=2')[1]['data']
    variables['b11Origin'] = airports[0]['id']
    variables['b11Destination'] = airports[1]['id']
    try:
        request('Probe client', 'POST', '/clients', {'firstName': 'Postman', 'lastName': 'B11'}, 201, 'b11Client')
        made.append(('clients', 'b11Client'))
        request('Probe trip', 'POST', '/trips', {'clientId': '{{b11Client}}', 'type': 'ONE_WAY', 'status': 'BOOKED',
            'basePrice': 20000, 'fetEnabled': True, 'fetRate': 0.075,
            'legs': [{'originAirportId': '{{b11Origin}}', 'destinationAirportId': '{{b11Destination}}', 'departureDate': '2026-12-18'}]},
            201, 'b11Trip', ["pm.sendRequest(pm.variables.get('baseUrl') + '/airports?limit=2', function (err, res) {",
                "if (err || res.code !== 200) throw new Error('Airports lookup failed');",
                "const ports = res.json().data; pm.collectionVariables.set('b11Origin', ports[0].id); pm.collectionVariables.set('b11Destination', ports[1].id); });"])
        made.append(('trips', 'b11Trip'))
        request('Money on account', 'POST', '/client-credits', {'clientId': '{{b11Client}}', 'type': 'CREDIT', 'amount': 50000, 'occurredAt': '2026-12-03'}, 201, 'b11Funds')
        made.append(('client-credits', 'b11Funds'))
        request('Apply before FET', 'POST', '/client-credits', {'clientId': '{{b11Client}}', 'type': 'APPLICATION', 'amount': 5000,
            'occurredAt': '2026-12-03', 'appliedToTripId': '{{b11Trip}}', 'beforeFet': True}, 201, 'b11Application')
        made.append(('client-credits', 'b11Application'))
        request('Credit exceeds charter', 'POST', '/client-credits', {'clientId': '{{b11Client}}', 'type': 'APPLICATION', 'amount': 21000,
            'occurredAt': '2026-12-03', 'appliedToTripId': '{{b11Trip}}', 'beforeFet': True}, 400)
        request('Ceiling after credit', 'POST', '/receivables', {'tripId': '{{b11Trip}}', 'amount': 16125.01}, 400)
        request('No trip without FET', 'POST', '/receivables', {'clientId': '{{b11Client}}', 'description': 'Ground transport, Miami', 'amount': 500}, 201, 'b11Ground')
        made.append(('receivables', 'b11Ground'))
        request('No trip with FET', 'POST', '/receivables', {'clientId': '{{b11Client}}', 'description': 'Taxable miscellaneous charge', 'amount': 1000, 'chargeFet': True}, 201, 'b11Taxed')
        made.append(('receivables', 'b11Taxed'))
        request('Missing client', 'POST', '/receivables', {'description': 'Catering', 'amount': 500}, 400)
        request('Missing description', 'POST', '/receivables', {'clientId': '{{b11Client}}', 'amount': 500}, 400)
        request('Typed FET on no trip', 'POST', '/receivables', {'clientId': '{{b11Client}}', 'description': 'Catering', 'amount': 500, 'fetAmount': 10}, 400)
        request('Charge FET with trip', 'POST', '/receivables', {'tripId': '{{b11Trip}}', 'amount': 500, 'chargeFet': True}, 400)
        request('Kind cannot change', 'PATCH', '/receivables/{{b11Ground}}', {'tripId': '{{b11Trip}}'}, 400)
        request('No trip filter', 'GET', '/receivables?withoutTrip=true')
    finally:
        # Explicit final requests, also captured on the builder's run. Applications
        # precede funds, invoices precede trips, and the client comes last.
        order = ['b11Ground', 'b11Taxed', 'b11Application', 'b11Funds', 'b11Trip', 'b11Client']
        for key in order:
            resource = next((resource for resource, saved in made if saved == key), None)
            if resource:
                request('Teardown ' + key, 'DELETE', '/' + resource + '/{{' + key + '}}', expected=204)
