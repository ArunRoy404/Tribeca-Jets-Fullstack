#!/usr/bin/env python3
"""
Builds `30 · Settings`, capturing every example from a live API.

    POSTMAN_BASE=http://localhost:4100/api python3 postman/build_settings_folder.py
    cd postman && python3 rewrite_body_comments.py

Run against an API with `MAIL_DRIVER=log` and its own Redis (README): the
"require 2FA for administrators" example signs an administrator in, which
sends a code.

The settings are the company's real ones, so the folder **restores them
exactly**: the builder puts back every value it changed, and the Newman run
saves the whole set in `01` and sends it back in `08 · Teardown`.
"""

from __future__ import annotations

import json
import pathlib
import urllib.error
import uuid
import urllib.request

from builder_common import BASE, FIXTURES, WRITE_HEADERS, Session, ensure_variables, example, script, sign_in_as, url
from collection_order import place_folder
from session_setup import with_session

COLLECTION = pathlib.Path(__file__).with_name('Tribeca-Jets-API.postman_collection.json')
OWNER = 'admin@example.com'
BROKER = 'broker@example.com'
PHOTO = FIXTURES / 'sample-photo.png'
DOCUMENT = FIXTURES / 'sample-document.pdf'

SECTIONS_DOC = """One set of settings for the whole company (owner's decision, 7 Oct 2026) — never per user. One object per Settings screen:

| Section | Fields | Read by |
|---|---|---|
| `company` | `companyName`, `companyTimeZone` (IANA name, default `America/New_York` — "today" for anyone without their own; never in the public branding), `companyEmail`, `website`, `phone`, `address`, `clientServicesLabel`, `logoUrl`, `showContactBlock`, `logoOnDocuments`, `showBrokerContact` | The public branding (every sidebar, the sign-in page); documents when they are built |
| `defaults` | `defaultMarkupPercent`, `quoteValidityHours`, `defaultFetPercent`, `followUpIntervalDays`, `defaultLeadStage`, `defaultQuoteTerms` | Quotes, Trips, Clients and Leads — each when its module is reviewed. **New records only.** |
| `security` | `idleLogoutEnabled`, `idleTimeoutMinutes`, `idleWarningMinutes`, `showIdleWarning`, `requireAdminTwoFactor` | Auth, now: whether idle sign-out happens at all (`idleLogoutEnabled`, true/false — off, the browser runs no timer and the API stops refusing idle sessions), the idle limit, the warning (`/auth/me` → `session`) and sign-in |
| `rateLimits` | `failedSignInLimit`, `failedSignInWindowMinutes`, `signInLockoutMinutes`, `failedSignInScope`, `codeSendLimit`, `codeSendWindowMinutes`, `codeAttemptLimit` | Auth, now: **only failures are limited** (15 Oct 2026). A wrong password counts (an unknown email too); a correct sign-in is never limited and clears the count. The failure that reaches the limit, and every attempt during the pause, answers 429 saying how long. Codes emailed (two-factor resends, reset codes) are counted per address; wrong guesses per code. A wrong current password on My Account follows the same limit, counted apart. |
| `notifications` | `notificationEmailsEnabled` (boolean, default true; controls all notification emails), `flightAlertsToBrokers`, `followUpReminders`, `paymentReminders`, `quoteExpiryReminders`, `quoteExpiryWarningHours`, `paymentReminderDays`, `followUpReminderMinutes`, `fetDueDays` (integer 0–365, default 14), `fetWarningDays` (integer 0–365, default 3), `fetReminders` (boolean, default true) | Read by FET allocation/deadlines and NotificationsService, RemindersService and FlightTrackingService.update |

**Fixed choices (case-sensitive numbers):** `quoteValidityHours` 12 · 24 · 48 · 72 · 168 — `followUpIntervalDays` 1 · 2 · 3 · 5 · 7 — `idleTimeoutMinutes` 5 · 10 · 15 · 30 · 60 — `idleWarningMinutes` 1 · 2 · 5 (less than the timeout) — `quoteExpiryWarningHours` 1 · 2 · 4 · 12 · 24 — `paymentReminderDays` 0 · 1 · 3 · 7 — `followUpReminderMinutes` 0 · 15 · 60 · 1440 — `failedSignInLimit` 3 · 5 · 10 · 20 · `null` (Never) — `failedSignInWindowMinutes` 5 · 15 · 30 · 60 — `signInLockoutMinutes` 1 · 5 · 15 · 30 · 60 · 1440 — `codeSendLimit` 3 · 5 · 10 · `null` — `codeSendWindowMinutes` 15 · 30 · 60 — `codeAttemptLimit` 3 · 5 · 10 · `null`. `failedSignInScope`: ACCOUNT_AND_IP (default — one email on one network) | ACCOUNT (one email from anywhere) | IP (everyone on one network). A `null` limit is \"Never\": nothing is counted, and a pause already running lifts. `defaultLeadStage`: NEW | CONTACTED | QUALIFIED | PROPOSAL | QUOTED | WON | LOST.

**Permissions:** reading needs Settings · View, changing needs Settings · Edit — administrators by default; every other role is locked out (403). The branding and the logo are **public**. `GET /settings/desk-defaults` is a separate, narrow read for every signed-in staff member, with no Settings permission; the markup is omitted."""


def fetch_bytes(path: str) -> tuple[int, int, dict]:
    """GET without a session; the logo's body is the image, so read it raw."""
    try:
        with urllib.request.urlopen(BASE + path) as response:
            return response.status, len(response.read()), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, 0, {}


def capture() -> dict:
    owner, broker, anonymous = Session(OWNER), Session(BROKER), Session(None)
    cap: dict = {}

    status, before = owner.request('GET', '/settings')
    assert status == 200, before
    saved = before['data']
    original = {section: dict(saved[section]) for section in ('company', 'defaults', 'security', 'rateLimits', 'notifications')}

    cap['read'] = (status, before)
    cap['read_broker'] = broker.request('GET', '/settings')
    cap['read_anonymous'] = anonymous.request('GET', '/settings')
    cap['desk_broker'] = broker.request('GET', '/settings/desk-defaults')
    cap['desk_agent'] = Session('agent@example.com').request('GET', '/settings/desk-defaults')
    cap['desk_anonymous'] = anonymous.request('GET', '/settings/desk-defaults')

    probe_validity = 48 if saved['defaults']['quoteValidityHours'] != 48 else 72
    cap['patch_body'] = {'defaults': {'quoteValidityHours': probe_validity}, 'notifications': {'notificationEmailsEnabled': not saved['notifications']['notificationEmailsEnabled'], 'fetDueDays': 14, 'fetWarningDays': 3, 'fetReminders': not saved['notifications']['fetReminders']}}
    cap['patch'] = owner.request('PATCH', '/settings', cap['patch_body'])
    cap['patch_option'] = owner.request('PATCH', '/settings', {'defaults': {'quoteValidityHours': 36}})
    cap['patch_key'] = owner.request('PATCH', '/settings', {'defaults': {'quoteValidity': 48}})
    cap['patch_warning'] = owner.request('PATCH', '/settings', {'security': {'idleTimeoutMinutes': 5, 'idleWarningMinutes': 5}})
    cap['patch_broker'] = broker.request('PATCH', '/settings', cap['patch_body'])
    # The company time zone — changed here, put back with everything else below.
    cap['tz_body'] = {'company': {'companyTimeZone': 'Europe/London'}}
    cap['patch_tz'] = owner.request('PATCH', '/settings', cap['tz_body'])
    cap['patch_tz_bad'] = owner.request('PATCH', '/settings', {'company': {'companyTimeZone': 'GMT+6'}})

    # Rate limits: a limit set to Never, a value not offered, then a tighter
    # limit and a probe address (no account, so no real person is paused).
    cap['limits_body'] = {'rateLimits': {'failedSignInLimit': None, 'codeSendLimit': 5}}
    cap['patch_limits'] = owner.request('PATCH', '/settings', cap['limits_body'])
    cap['patch_limit_bad'] = owner.request('PATCH', '/settings', {'rateLimits': {'failedSignInLimit': 7}})
    owner.request('PATCH', '/settings', {'rateLimits': {'failedSignInLimit': 3, 'signInLockoutMinutes': 1}})
    probe, anonymous_probe = f'locked-{uuid.uuid4().hex[:8]}@example.com', Session(None)
    cap['probe_body'] = {'email': probe, 'password': 'not-the-password'}
    anonymous_probe.request('POST', '/auth/login', cap['probe_body'])
    cap['limit_warning'] = anonymous_probe.request('POST', '/auth/login', cap['probe_body'])
    cap['limit_paused'] = anonymous_probe.request('POST', '/auth/login', cap['probe_body'])

    # A document is not a logo.
    _, document = owner.upload('/uploads/document', DOCUMENT, {'label': 'Not a logo'})
    cap['patch_logo_doc'] = owner.request('PATCH', '/settings', {'company': {'logoUrl': document['data']['url']}})
    owner.request('DELETE', f"/uploads/{document['data']['id']}")

    # Branding, with and without the contact block.
    cap['branding'] = anonymous.request('GET', '/settings/branding')
    owner.request('PATCH', '/settings', {'company': {'showContactBlock': not saved['company']['showContactBlock']}})
    cap['branding_toggled'] = anonymous.request('GET', '/settings/branding')
    contact_on = saved['company']['showContactBlock']

    # The logo: none, then one.
    owner.request('PATCH', '/settings', {'company': {'logoUrl': None}})
    cap['logo_none'] = anonymous.request('GET', '/settings/branding/logo')
    cap['logo_png_none'] = anonymous.request('GET', '/settings/branding/logo?format=png')
    _, photo = owner.upload('/uploads/image', PHOTO, {'visibility': 'PUBLIC', 'label': 'Company logo'})
    cap['logo_body'] = {'company': {'logoUrl': photo['data']['url']}}
    cap['patch_logo'] = owner.request('PATCH', '/settings', cap['logo_body'])
    _, branding = anonymous.request('GET', '/settings/branding')
    cap['logo_path'] = branding['data']['logoUrl'].removeprefix('/api')
    cap['logo_fetch'] = fetch_bytes(cap['logo_path'])
    cap['logo_png_fetch'] = fetch_bytes(cap['logo_path'] + '&format=png')
    assert cap['logo_png_fetch'][0] == 200, cap['logo_png_fetch']
    assert cap['logo_png_fetch'][2].get('Content-Type', '').startswith('image/png'), cap['logo_png_fetch']

    # The logo for dark backgrounds (10 Nov 2026): none, then one — the same
    # probe image, filed for the dark places.
    owner.request('PATCH', '/settings', {'company': {'logoOnDarkUrl': None}})
    cap['on_dark_none'] = anonymous.request('GET', '/settings/branding/logo-on-dark')
    owner.request('PATCH', '/settings', {'company': {'logoOnDarkUrl': photo['data']['url']}})
    _, branding = anonymous.request('GET', '/settings/branding')
    cap['on_dark_path'] = branding['data']['logoOnDarkUrl'].removeprefix('/api')
    cap['on_dark_fetch'] = fetch_bytes(cap['on_dark_path'])

    # Require 2FA for administrators, then sign the owner in.
    owner.request('PATCH', '/settings', {'security': {'requireAdminTwoFactor': True}})
    cap['admin_2fa'] = Session(None).request('POST', '/auth/login', {'email': OWNER, 'password': 'ChangeMe123!'})

    # Put back exactly what was there.
    status, restored = owner.request('PATCH', '/settings', original)
    assert status == 200, restored
    for section, values in original.items():
        assert restored['data'][section] == values, (section, restored['data'][section], values)
    cap['teardown'] = (status, restored)
    # The probe logo is not the company's; archive it like any other probe.
    if photo['data']['url'] != original['company']['logoUrl']:
        owner.request('DELETE', f"/uploads/{photo['data']['id']}")
    cap['original'] = original
    cap['contact_on'] = contact_on
    return cap


def build(cap: dict) -> dict:
    patch_raw = """{
  "defaults": { "quoteValidityHours": {{probeValidity}} }, // optional · 12 | 24 | 48 | 72 | 168 hours
  "notifications": {
    "notificationEmailsEnabled": __NOTICE_ENABLED__ // optional boolean, default true; email copies only; bell always on; security and composed email unaffected
  }
}""".replace('__NOTICE_ENABLED__', json.dumps(cap['patch_body']['notifications']['notificationEmailsEnabled']))
    ok_label = 'branding with the contact block' if cap['contact_on'] else 'branding without the contact block'
    toggled_label = 'branding without the contact block' if cap['contact_on'] else 'branding with the contact block'
    return {
        'name': '30 · Settings',
        'description': SECTIONS_DOC,
        'item': [
            {
                'name': '01 · Read the settings',
                'event': [script('test', [
                    "pm.test('200 OK', () => pm.response.to.have.status(200));",
                    "const current = pm.response.json().data;",
                    "pm.test('one object per screen', () =>",
                    "  pm.expect(current).to.include.keys('company', 'defaults', 'security', 'rateLimits', 'notifications'));",
                    "// Saved whole, so 07 · Teardown can put every value back.",
                    "const { updatedAt, ...sections } = current;",
                    "pm.collectionVariables.set('settingsBefore', JSON.stringify(sections));",
                    "pm.collectionVariables.set('probeValidity', current.defaults.quoteValidityHours === 48 ? 72 : 48);",
                ])],
                'request': {
                    'method': 'GET', 'header': [], 'url': url('/settings'),
                    'description': 'The company\'s settings, one object per Settings screen, in the shape `PATCH` accepts. Needs Settings · View.',
                },
                'response': [
                    example('200 · The settings', 'GET', '/settings', *cap['read']),
                    example('403 · A broker (Settings is locked for the role)', 'GET', '/settings', *cap['read_broker']),
                    example('401 · Signed out', 'GET', '/settings', *cap['read_anonymous']),
                ],
            },
            {
                'name': '02 · Change a setting',
                'event': [script('test', [
                    "pm.test('200 OK', () => pm.response.to.have.status(200));",
                    "pm.test('the change is stored', () => pm.expect(pm.response.json().data.defaults.quoteValidityHours)",
                    "  .to.eql(Number(pm.collectionVariables.get('probeValidity'))));",
                ])],
                'request': {
                    'method': 'PATCH', 'header': WRITE_HEADERS, 'url': url('/settings'),
                    'body': {'mode': 'raw', 'raw': patch_raw},
                    'description': (
                        'Send one or more sections, and in each only the fields to change — a Settings screen saves '
                        'its own section. **Absent fields are left alone**; an emptied text field (`""`) clears it. '
                        'Every section is strict: an unknown key is a 400, not a save that quietly did nothing.\n\n'
                        'A default seeds the **next** record; quotes and clients that already exist never change.\n\n'
                        'Audited as `settings.updated` with each value that moved (`{ field: { from, to } }`). '
                        'Needs Settings · Edit.'
                    ),
                },
                'response': [
                    example('200 · Saved', 'PATCH', '/settings', *cap['patch'], req_body=cap['patch_body']),
                    example('200 · A logo set (an image upload URL)', 'PATCH', '/settings', *cap['patch_logo'],
                            req_body=cap['logo_body']),
                    example('200 · The company time zone set', 'PATCH', '/settings', *cap['patch_tz'],
                            req_body=cap['tz_body']),
                    example('400 · A fixed offset is not a time zone', 'PATCH', '/settings', *cap['patch_tz_bad'],
                            req_body={'company': {'companyTimeZone': 'GMT+6'}}),
                    example('400 · Not one of the offered values', 'PATCH', '/settings', *cap['patch_option'],
                            req_body={'defaults': {'quoteValidityHours': 36}}),
                    example('400 · An unknown field', 'PATCH', '/settings', *cap['patch_key'],
                            req_body={'defaults': {'quoteValidity': 48}}),
                    example('400 · The warning must come before the timeout', 'PATCH', '/settings',
                            *cap['patch_warning'], req_body={'security': {'idleTimeoutMinutes': 5, 'idleWarningMinutes': 5}}),
                    example('400 · A document is not a logo', 'PATCH', '/settings', *cap['patch_logo_doc'],
                            req_body={'company': {'logoUrl': '/api/uploads/<a document>'}}),
                    example('403 · A broker', 'PATCH', '/settings', *cap['patch_broker'], req_body=cap['patch_body']),
                    example('200 · Rate limits — a limit set to Never (null)', 'PATCH', '/settings',
                            *cap['patch_limits'], req_body=cap['limits_body']),
                    example('400 · A rate limit that is not offered', 'PATCH', '/settings', *cap['patch_limit_bad'],
                            req_body={'rateLimits': {'failedSignInLimit': 7}}),
                    example('401 · Then, with 3 failed sign-ins allowed, the second wrong password warns',
                            'POST', '/auth/login', *cap['limit_warning'], req_body=cap['probe_body']),
                    example('429 · …and the third pauses sign-in, saying for how long',
                            'POST', '/auth/login', *cap['limit_paused'], req_body=cap['probe_body']),
                    example('200 · Then, with "require 2FA for administrators" on, the owner signing in is asked for a code',
                            'POST', '/auth/login', *cap['admin_2fa'],
                            req_body={'email': OWNER, 'password': '{{password}}'}),
                ],
            },
            {
                'name': '03 · Company branding (public)',
                'event': [script('test', [
                    "pm.test('200 OK', () => pm.response.to.have.status(200));",
                    "pm.test('carries the company name', () => pm.expect(pm.response.json().data.companyName).to.be.a('string'));",
                ])],
                'request': {
                    'method': 'GET', 'header': [], 'url': url('/settings/branding'),
                    'description': (
                        '**Public — no session.** The sign-in page and every sidebar read it.\n\n'
                        '- `companyName` and `logoUrl` always. `logoUrl` is the public logo route below, versioned '
                        'by its upload (`?v=`), so a new logo is a new address — never the upload URL, which needs '
                        'a session.\n'
                        '- `contact` (email, website, phone, address, client-services label) **only while '
                        '`showContactBlock` is on**; otherwise `null`.\n'
                        '- `documents`: the three client-facing document switches.\n\n'
                        'Nothing else — no defaults, security policy or notification settings.'
                    ),
                },
                'response': [
                    example(f'200 · The {ok_label}', 'GET', '/settings/branding', *cap['branding']),
                    example(f'200 · The {toggled_label}', 'GET', '/settings/branding', *cap['branding_toggled']),
                ],
            },
            {
                'name': '04 · Company logo (public)',
                'event': [script('test', [
                    "// 200 with the image when a logo is set, 404 when none is.",
                    "pm.test('200 or 404', () => pm.expect(pm.response.code).to.be.oneOf([200, 404]));",
                    "if (pm.response.code === 200) {",
                    "  pm.test('an image', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('image/'));",
                    "}",
                ])],
                'request': {
                    'method': 'GET', 'header': [], 'url': url('/settings/branding/logo'),
                    'description': (
                        '**Public — no session.** The logo image itself, for `<img src>` on the sign-in page and in '
                        'every sidebar. Only the one upload the settings name is ever served here, so this is not a '
                        'way to read any other file. Cached for an hour; a new logo has a new `?v=` address. '
                        '404 when no logo is set — the app then shows its built-in mark.'
                    ),
                },
                'response': [
                    example('200 · The logo', 'GET', cap['logo_path'], cap['logo_fetch'][0],
                            {'_': f"The body is the image itself — {cap['logo_fetch'][1]} bytes of "
                                  f"{cap['logo_fetch'][2].get('Content-Type', 'image')}."}, preview='text'),
                    example('404 · No logo set', 'GET', '/settings/branding/logo', *cap['logo_none']),
                ],
            },
            {
                'name': '05 · Company logo for dark backgrounds (public)',
                'event': [script('test', [
                    "// 200 with the image when one is set, 404 when none is.",
                    "pm.test('200 or 404', () => pm.expect(pm.response.code).to.be.oneOf([200, 404]));",
                    "if (pm.response.code === 200) {",
                    "  pm.test('an image', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('image/'));",
                    "}",
                ])],
                'request': {
                    'method': 'GET', 'header': [], 'url': url('/settings/branding/logo-on-dark'),
                    'description': (
                        '**Public — no session.** The optional second logo the app draws on dark backgrounds — '
                        'the sidebar (Settings › Company & Branding › "Logo for dark backgrounds", 10 Nov 2026). '
                        'Only the one upload `logoOnDarkUrl` names is served here. 404 when none is set — the app '
                        'then draws the main logo there too.'
                    ),
                },
                'response': [
                    example('200 · The logo for dark backgrounds', 'GET', cap['on_dark_path'], cap['on_dark_fetch'][0],
                            {'_': f"The body is the image itself — {cap['on_dark_fetch'][1]} bytes of "
                                  f"{cap['on_dark_fetch'][2].get('Content-Type', 'image')}."}, preview='text'),
                    example('404 · None set', 'GET', '/settings/branding/logo-on-dark', *cap['on_dark_none']),
                ],
            },
            {
                'name': '06 · Company logo as PNG (public)',
                'event': [script('test', [
                    "pm.test('200 or 404', () => pm.expect(pm.response.code).to.be.oneOf([200, 404]));",
                    "if (pm.response.code === 200) { pm.test('PNG image', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('image/png')); }",
                ])],
                'request': {
                    'method': 'GET', 'header': [],
                    'url': url('/settings/branding/logo', [{'key': 'format', 'value': 'png', 'description': 'Optional; exact value png converts to PNG. Default: omitted, serve stored type.'}]),
                    'description': 'Public PNG rendering for email clients. Optional `format=png` (case-sensitive); omit it to serve the stored type. 404 when no logo is set or the image cannot be decoded. `v` is an optional upload-id cache key with no default; it never selects another upload. The logo-on-dark route accepts the same parameters.',
                },
                'response': [
                    example('200 · PNG logo', 'GET', '/settings/branding/logo?format=png', cap['logo_png_fetch'][0],
                            {'_': f"PNG image body — {cap['logo_png_fetch'][1]} bytes."}, preview='text'),
                    example('404 · No logo set', 'GET', '/settings/branding/logo?format=png', *cap['logo_png_none']),
                ],
            },
            {
                'name': '07 · Desk defaults (broker)',
                'event': [script('prerequest', sign_in_as('brokerEmail', 'broker')), script('test', [
                    "pm.test('200 OK', () => pm.response.to.have.status(200));",
                    "pm.test('five defaults only', () => pm.expect(Object.keys(pm.response.json().data)).to.have.members(['quoteValidityHours', 'defaultFetPercent', 'defaultQuoteTerms', 'defaultLeadStage', 'followUpIntervalDays']));",
                ])],
                'request': {'method': 'GET', 'header': [], 'url': url('/settings/desk-defaults'),
                            'description': 'Open to signed-in staff, including broker and assistant; referral agents are refused. Exactly six form defaults. No markup, company banking or security fields. Margin policy is applied on the server by Quotes suggested-price.'},
                'response': [
                    example('200 · Broker defaults', 'GET', '/settings/desk-defaults', *cap['desk_broker']),
                    example('403 · Referral agent', 'GET', '/settings/desk-defaults', *cap['desk_agent']),
                    example('401 · No session', 'GET', '/settings/desk-defaults', *cap['desk_anonymous']),
                ],
            },
            {
                'name': '08 · Teardown — put the settings back',
                'event': [
                    script('prerequest', [
                        "// Every value as 01 read it, so the run changes nothing the desk set.",
                        "pm.variables.set('settingsBody', pm.collectionVariables.get('settingsBefore'));",
                    ]),
                    script('test', [
                        "pm.test('restored', () => pm.response.to.have.status(200));",
                        "const before = JSON.parse(pm.collectionVariables.get('settingsBefore'));",
                        "pm.test('exactly as before', () => {",
                        "  pm.expect(pm.response.json().data.defaults).to.eql(before.defaults);",
                        "  pm.expect(pm.response.json().data.rateLimits).to.eql(before.rateLimits);",
                        "});",
                    ]),
                ],
                'request': {
                    'method': 'PATCH', 'header': WRITE_HEADERS, 'url': url('/settings'),
                    'body': {'mode': 'raw', 'raw': '{{settingsBody}}'},
                    'description': 'Sends back every value `01` read. The run is a demonstration; it must not change a setting the desk chose.',
                },
                'response': [
                    example('200 · Restored', 'PATCH', '/settings', *cap['teardown'], req_body=cap['original']),
                ],
            },
        ],
    }


def main() -> None:
    collection = json.loads(COLLECTION.read_text(encoding='utf-8'))
    ensure_variables(collection, {'settingsBefore': '', 'probeValidity': '48'})
    folder = with_session(build(capture()), 'owner')
    place_folder(collection, folder)
    COLLECTION.write_text(json.dumps(collection, indent=2) + '\n', encoding='utf-8')
    print(f"wrote {folder['name']}: {len(folder['item'])} requests, "
          f"{sum(len(r['response']) for r in folder['item'])} examples")


if __name__ == '__main__':
    main()
