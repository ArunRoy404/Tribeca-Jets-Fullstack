#!/usr/bin/env python3
"""B8 Airport FBO directory. Live capture only when explicitly run on the isolated Postman API.
After capture: run rewrite_body_comments.py from postman/. Not run during B8 implementation.
"""
from __future__ import annotations
import json
import pathlib
import uuid
from builder_common import Session, MISSING, WRITE_HEADERS, example, script, status_test, url, copy_folder_login, ensure_variables, sign_in_as
from collection_order import place_folder
COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')

def request_item(name, method, path, session, payload=None, raw=None, code=200, label='Success', runtime_path=None, events=None):
    status, response = session.request(method, path, payload)
    captured = example(f'{code} · {label}', method, path, status, response, req_body=payload)
    request = {'method': method, 'header': WRITE_HEADERS if method != 'GET' else [], 'url': url(runtime_path or path), 'description': 'No query parameters.'}
    if payload is not None:
        request['body'] = {'mode': 'raw', 'raw': raw or json.dumps(payload, indent=2), 'options': {'raw': {'language': 'json'}}}
    return {'name': name, 'request': request, 'event': [status_test(code, label), *(events or [])], 'response': [captured]}, response

def build(owner, broker, anonymous):
    airports = owner.request('GET', '/airports?limit=2')[1]['data']
    airport_id = airports[0]['id']
    payload = {'airportId': airport_id, 'name': 'Probe FBO ' + uuid.uuid4().hex[:8], 'addressLine': '100 Aviation Way', 'city': 'Sample City', 'region': 'NY', 'postalCode': '10001', 'country': 'USA', 'phone': '+1 212 555 0100', 'email': 'ops@example.com', 'notes': 'Postman probe; archived in teardown.'}
    descriptions = {'airportId': 'required UUID of a live airport', 'name': 'required string, 1-200 chars', 'addressLine': 'optional string, max 300', 'city': 'optional string, max 120', 'region': 'optional string, max 120', 'postalCode': 'optional string, max 20', 'country': 'optional string, max 120', 'phone': 'optional string, max 40', 'email': 'optional email, max 254', 'notes': 'optional string, max 5000'}
    fields = {**payload, 'airportId': '{{fboAirportId}}'}
    raw = '{\n' + '\n'.join('  ' + json.dumps(key) + ': ' + json.dumps(value) + (',' if index < len(fields) - 1 else '') + ' // ' + descriptions[key] for index, (key, value) in enumerate(fields.items())) + '\n}' 
    items = []
    setup = script('prerequest', ["const fboBase = pm.variables.get('baseUrl');", "pm.sendRequest(fboBase + '/airports?limit=1', (err, res) => { if (err || res.code !== 200) return; pm.collectionVariables.set('fboAirportId', res.json().data[0].id); });"])
    item, created = request_item('01 · Create FBO', 'POST', '/airport-fbos', owner, payload, raw, 201, 'Created', events=[setup, script('test', ["pm.collectionVariables.set('probeFboId', pm.response.json().data.id);"])])
    items.append(item); fbo_id = created['data']['id']
    try:
        item, _ = request_item('02 · List airport FBOs', 'GET', '/airport-fbos?airportId=' + airport_id, owner, runtime_path='/airport-fbos')
        item['request']['url'] = url('/airport-fbos', [
            {'key': 'airportId', 'value': '{{fboAirportId}}', 'description': 'Optional UUID; default all airports.'},
            {'key': 'archived', 'value': 'false', 'description': 'true | false; default false, only live rows.'},
            {'key': 'page', 'value': '1', 'description': 'Integer >=1, default 1.'},
            {'key': 'limit', 'value': '10', 'description': 'Integer 1-100, default 10.'},
            {'key': 'search', 'value': '', 'disabled': True, 'description': 'Optional name/city phrase; default omitted, max 200.'},
            {'key': 'sortBy', 'value': 'createdAt', 'description': 'createdAt | name | city; default createdAt.'},
            {'key': 'sortOrder', 'value': 'desc', 'description': 'asc | desc; default desc.'},
        ]); items.append(item)
        for args in [
            ('03 · Read FBO', 'GET', f'/airport-fbos/{fbo_id}', owner, None, None, 200, 'Read', '/airport-fbos/{{probeFboId}}'),
            ('04 · Update FBO', 'PATCH', f'/airport-fbos/{fbo_id}', owner, {'phone': '+1 212 555 0101'}, None, 200, 'Updated', '/airport-fbos/{{probeFboId}}'),
            ('05 · 400 · Missing airport', 'POST', '/airport-fbos', owner, {'airportId': MISSING, 'name': 'Refused probe'}, None, 400, 'Missing airport'),
            ('06 · 400 · Empty name', 'POST', '/airport-fbos', owner, {'airportId': airport_id, 'name': ''}, '{"airportId":"{{fboAirportId}}","name":""}', 400, 'Empty name'),
            ('07 · 403 · No airport edit', 'POST', '/airport-fbos', broker, payload, raw, 403, 'No airport edit'),
            ('08 · 401 · No session', 'GET', '/airport-fbos', anonymous, None, None, 401, 'No session'),
            ('09 · 404 · Missing FBO', 'GET', '/airport-fbos/' + MISSING, owner, None, None, 404, 'Missing FBO'),
            ('10 · Archive FBO', 'DELETE', f'/airport-fbos/{fbo_id}', owner, None, None, 204, 'Archived', '/airport-fbos/{{probeFboId}}'),
            ('11 · Read archived FBO', 'GET', f'/airport-fbos/{fbo_id}', owner, None, None, 200, 'Archived row readable', '/airport-fbos/{{probeFboId}}'),
            ('12 · Restore FBO', 'POST', f'/airport-fbos/{fbo_id}/restore', owner, None, None, 200, 'Restored', '/airport-fbos/{{probeFboId}}/restore'),
        ]:
            item = request_item(*args)[0]
            if args[0].startswith('07'):
                item['event'].insert(0, script('prerequest', sign_in_as('brokerEmail', 'broker')))
            if args[0].startswith('08'):
                item['request']['header'] = [{'key': 'Cookie', 'value': 'tj_access=invalid; tj_refresh=invalid'}]
            items.append(item)
        items.append(request_item('13 · Teardown — archive probe', 'DELETE', f'/airport-fbos/{fbo_id}', owner, code=204, label='Archived', runtime_path='/airport-fbos/{{probeFboId}}')[0])
    finally:
        # Capture can fail before the last request. Leave no live probe then either.
        owner.request('DELETE', f'/airport-fbos/{fbo_id}')
    return {'name': '34 · Airport FBOs', 'description': 'Airport directory. Staff session reads; all writes require AIRPORTS · EDIT. Each optional contact field accepts null on PATCH to clear. All probe rows are archived.', 'item': items}

def main():
    collection = json.loads(COLLECTION.read_text())
    folder = build(Session('admin@example.com'), Session('broker@example.com'), Session(None))
    copy_folder_login(collection, folder)
    place_folder(collection, folder)
    ensure_variables(collection, {'fboAirportId': '', 'probeFboId': '', 'brokerEmail': 'broker@example.com'})
    COLLECTION.write_text(json.dumps(collection, indent=2) + '\n')

if __name__ == '__main__':
    main()
