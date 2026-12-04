# Tribeca Jets Command Center — working agreement

A private-jet charter brokerage CRM. Two apps, deployed separately:

- `Frontend/` — Next.js 16, **JavaScript** (not TypeScript).
- `Backend/` — NestJS 12, **TypeScript**, ESM.

The language split is deliberate and settled. Never migrate the frontend to TS or the backend to JS.

**This file is the whole rulebook.** It used to be three — root, `Frontend/`,
`Backend/` — and a rule could live in any of them, so the same question got two
answers depending on which directory you were in. `Frontend/AGENTS.md` and
`Backend/AGENTS.md` now point here and carry no rules of their own, and the
three `CLAUDE.md` files import this one. There is exactly one place a rule can
live, and one place to look for it.

It is in three parts: what applies **everywhere**, then **backend**, then
**frontend**. Read part one whatever you are touching.

Alongside it: `HANDOFF.md` at the root (where the project is, what is next,
the session log — read it first), and in `docs/`:

- `REVIEW_PLAYBOOK.md` — the module-review procedure, the shared components a
  reviewed module must use, how the owner works, and the local environment.
  For every AI tool; `GEMINI.md`, `.agent/` and `.claude/commands/` point to
  it and to this file.

- `Tribeca_Jets_Command_Center_Team_Scope.docx` — the signed scope. The
  baseline, and not always right: §13 specifies MongoDB for a database that is
  relational throughout, and §17 lists twenty-two decisions still open. Where it
  and the build disagree, say so in a sentence and keep going under a stated
  assumption. Never silently pick a side.
- `MODULES.md` — what each module is and why it sits where it does in the queue.
- `MODULE_FEATURE_STATUS.md` — per module, what is wired end to end today and
  what is deliberately blank until its dependency ships. Updated in the same
  pass as every module.

---

## Git: never commit, never push

**Do not run `git commit` or `git push` unless the user says so in that message.**

This is absolute. Not when a batch "feels done", not when tests pass, not when the user approves the *code*. Approval of work is not approval to commit. When the user does ask, commit in batches split by concern, and stop at the push if credentials are missing rather than trying to work around them.

Leaving finished work uncommitted in the tree is the correct resting state. Say what is uncommitted and why; do not fix it by committing.

## The old role matrix is gone (deleted 10 Nov 2026)

Until 10 Nov 2026 two permission systems ran side by side: the old role
matrix (`Permission` + `Scope` in `permissions.ts`, `@RequirePermissions` /
`PermissionsGuard`, `can` / `canWrite` / `scopeFor`, `/auth/me`'s `matrix`,
and the `ROLE_RESTRICTIONS_ENABLED` switch) and the per-person permissions
below. Every route and screen moved to the second, and the first was
deleted on both sides. **Never bring any of it back.**

- **What a person may do** is their own set — `@RequireAccess` on the
  route, `canDo` / `reachOf` in a service, `canAccess` / `reachOf` on a
  screen. Nothing else.
- **Who someone is** stays: `isAdministrator`, `isPartner`, the role list
  and labels, in `Backend/src/common/authorization/roles.ts` (it replaced
  `permissions.ts`). Identity reads the stored role directly — "the agent on
  a commission must be an agent", "you cannot change your own role", "an
  administrator reads every stored file", `@StaffOnly()`. Never use it for
  authority (see "Authority is never a role check in a service" below).
- **The temporary everyone-is-owner period (4–7 Oct 2026)** ran through
  that switch. Do not rebuild a switch to get past a 403 — fix the
  permission.

## Permissions are per person, module by module (since 7 Oct 2026)

**The owner's design, replacing the role matrix one module at a time.** A
permission is a **module** — one per sidebar screen — and an **action** in it
(`VIEW`, `CREATE`, `EDIT`, `ARCHIVE`, `ASSIGN`, `SEND`, `PAY`, `EXPORT`,
`VIEW_MONEY`, `VIEW_SENSITIVE`, `MANAGE_ACCESS`).

- **Catalogue:** `Backend/src/common/authorization/access.catalogue.ts` —
  each module's actions and the modules it `requires`. **Roles:**
  `access.roles.ts` — per role and module, the **reach** (OWN / ASSIGNED /
  ALL), the **defaults** and the **optional** extras. Anything else is
  **locked**: the role can never hold it. **Rules:** `access.ts`.
- **Roles are Super Admin, Admin, Broker, Assistant** (the signed scope, §4)
  **and Referral Agent** (client adjustment #11). `SENIOR_BROKER` was
  withdrawn on 7 Oct 2026; its accounts became brokers.
- **The Accountant** (Q4, 3 Dec 2026) holds only FET and reaches only routes marked `@OpenToAccountant()`; it never sees client names. FET reads require `FET · VIEW`, a deliberate financial-ledger exception to open picker reads.
- **Each user stores their own set**, `users.permissions` =
  `{ MODULE: [ACTION] }`, seeded from the role's defaults at invitation and
  adjusted for that one person. Changing the role defaults later does not
  touch existing people. A null column reads as the role's defaults.
- **Reach is the role's, never per person.** "A broker sees only their own"
  is not a checkbox.
- **The server refuses** a locked module or action, granting what the grantor
  does not hold (the owner excepted — role defaults are checked too, so
  inviting an admin is not a way round it), editing your own set, and editing
  the owner's. It adds VIEW to any ticked module and VIEW on what a ticked
  module requires. A role change without a set resets to the new role's
  defaults. Changing role or permissions needs `USERS · MANAGE_ACCESS`.
- **Every request loads the set** with the user (`JwtStrategy` →
  `user.access`), so a change applies on the next click. `/auth/me` returns it
  as `permissions: { MODULE: { reach, actions } }` (there is no `matrix`
  any more).
- **Backend:** a moved route carries `@RequireAccess(Module.X, Action.Y)`
  (`AccessGuard`); a service reads `canDo(user.access, …)` and
  `reachOf(user.access, …)`. **Frontend:** `usePermissions().canAccess(module,
  action)` / `reachOf(module)`; names in `src/lib/access.js`.
- **Which area a person uses is their real role, never a permission and
  never the temporary switch:** a Referral Agent works in `/portal`, staff
  in `/dashboard`. `homeFor` / `AreaGate` read the role, and `tj_modules`
  starts with `PORTAL` for a partner so `proxy.js` routes them before render.
- **The sidebar and pages follow the set already, for every module:** each
  item in `components/dashboard/nav/crmNav.js` names its module, `NavMain`
  hides what the person cannot view, and two layers refuse a page:
  - **`proxy.js`, before render**, from the `tj_modules` cookie — the
    modules the person may view, `DASHBOARD.TRIPS…`, written by the API on
    sign-in, every refresh and every `/auth/me`, cleared on sign-out. A
    refused page goes to `/dashboard/no-access?module=…`; `/dashboard`
    without the Dashboard goes to the first page they may open. It is a
    routing hint, not a credential — editing it only shows pages whose API
    calls are still refused — and a session without it is let through.
  - **`ModuleGate`, live**, from `/auth/me` — for a permission removed since
    the cookie was written.
- **Every module is on it** (the last, the staff directory's two routes,
  moved on 10 Nov 2026 to open staff reads with `@StaffOnly()`). Uploads
  carries no permission by design; its rules are identity-based.
- **A new action or module** is a line in the catalogue, a decision per role
  in `access.roles.ts`, and the check on its route — never a route that
  checks something the catalogue does not list.
- **Authority is never a role check in a service.** "Only an administrator
  can X" is an action in the catalogue that the Admin role holds by default
  and the owner can grant or withhold per person — not `isAdministrator`
  behind some other permission. `TRIPS · APPROVE` ("Approve trips", 10 Nov
  2026) is the example: the 9 Nov approval feature hard-coded
  `isAdministrator`, so the owner could neither give approval to a senior
  broker nor take it from an admin. `TRIPS · ASSIGN` ("Reassign trips",
  same day) is the second: the route checked it, but it was never in the
  catalogue, so only the role ever passed. `CLIENTS · VIEW_MONEY` ("See
  money on account", 20 Nov 2026) is the third: it replaces the Assistant
  role check on the Client Credits ledger and can be granted per person.
  **A new action that takes over an
  existing power ships with a migration that grants it to everyone who
  held that power**, or adding it silently takes it away (stored sets are
  never rewritten by a change of role defaults).

## Reads are open to every signed-in user; writes need the permission (since 8 Oct 2026)

**The owner's rule, applied to each module when it is reviewed.** Nothing
is readable without a session except the company branding. Beyond that:

- **Every `GET` needs only a session** — no `@RequireAccess` on it. Lists
  feed pickers in other modules (an airport, an operator, a client, a
  broker), and a picker must not vanish because someone lacks the screen.
- **Every write needs the person's own permission**:
  `@RequireAccess(Module.X, Action.CREATE / EDIT / ARCHIVE / …)` on the route.
- **Reach still filters reads.** A broker whose reach is OWN or ASSIGNED
  sees only their own rows in the list *and* in every picker; open reads
  never widen what a person reaches.
- **A write re-checks what was picked, on the server.** An id chosen from a
  picker is verified to exist, be live, and be within the caller's reach
  before it is stored — a named 400 otherwise. The picker's filtering is a
  convenience; the check is the server's.
- **Opening the module's screen is still `VIEW`** — the sidebar, `proxy.js`
  and `ModuleGate`. The data is open; the page is not.
- **Ask the owner before applying it** to a read that carries a field-level
  permission (`VIEW_MONEY`, `VIEW_SENSITIVE`), or one a referral agent must
  not see (the staff directory, desk data): the rule was given for picker
  data and those cases are not decided yet.

Done so far: **Airports** (pinned by `airports.controller.spec.ts`) and
**Operators**, **Aircraft**, **Clients**, **Leads & Agents**, **Trip Requests**, **Operator Sourcing**, **Quotes**, **Trips**, **Itineraries**, **Schedule**, **Flight Tracking**, **Empty Legs**, **Receivables**, **Operator Payments**, **Tasks Board**, **Email Templates**, **Document Vault** — with `@StaffOnly()`: an open read over desk data a partner
never needs refuses the referral agent (403) by stored role, in
`AccessGuard`. Put it on the controller for the whole module.
**Transactions** has `@StaffOnly()` and `@RequireAccess(Module.TRANSACTIONS, Action.VIEW)`: a read-only desk money ledger (pinned by `transactions.access.spec.ts`).
**Reports** has `@StaffOnly()` and `@RequireAccess(Module.REPORTS, Action.VIEW)` / `EXPORT`: desk financial analytics and operations export (pinned by `reports.access.spec.ts`).
**Dashboard** has `@StaffOnly()` and `@RequireAccess(Module.DASHBOARD, Action.VIEW)`: tiles, priorities, and audit feed with reach scoping (pinned by `dashboard.access.spec.ts`).
**Commissions** has open reads and per-person writes (`CREATE`, `PAY`, `ARCHIVE`), but does **not** carry `@StaffOnly()`: a partner referral agent reads their own commissions via the portal (`/portal/commissions`).
**Referrals** has open reads and per-person writes (`CREATE`, `EDIT`, `ARCHIVE`), and does **not** carry `@StaffOnly()`: partner referral agents submit referrals (`/portal/submit`), read their own submissions (`/portal/referrals`), and read portal resources (`/portal/resources`).
**Document Vault** sensitive categories (passports, IDs) require `DOCUMENTS · VIEW_SENSITIVE` on reads.
**Charter Rates** is the first "money" case, decided by the owner: its reads
need Quotes · View money, and changing a rate is administrators only.
**Expenses** (B13) is cost data, not picker data: its reads need
`EXPENSES · VIEW` and the controller carries `@StaffOnly()`; the Accountant
is not allowlisted. Only `EXPENSES · APPROVE` (Admin; locked for brokers
and assistants) includes or excludes an expense from profit.

**A picked airport is checked with `AirportsService.usable(id, label)`** —
live, or a 400 naming the field ("does not exist", or "KTEB has been
archived"). Every module that stores or uses an airport id calls it,
rather than its own query; Charter Rates was the first.

## How this project is built

The schema is **not** designed up front. Modules land one at a time and earlier ones get revised as later ones reveal what they actually needed. Two consequences:

- Expect to change existing schema/DTOs when a new module needs it. That is the plan working, not scope creep.
- When you build a module, **connect it to the modules it depends on** — real foreign keys, real role middleware, real cross-module queries. Do not leave a module islanded with a TODO.

The schedule is tight. Prefer the direct implementation over the configurable one. Do not build abstraction for modules that do not exist yet.

### Build order follows the dependency graph

**If B references A, A ships first.** Always. Before starting a module, list
what its records point at; anything not yet built moves ahead of it in the
queue.

This is not a preference about tidiness. A module built ahead of its
dependencies has to store `operator: "Jet Aviation"` as a string, and every
row written that way becomes a migration, a backfill and a set of broken joins
the day the real table arrives. Connecting modules with real foreign keys is
already the rule above; building them in dependency order is what makes it
possible to follow.

Read the frontend's dummy data to find the edges — the fields that name another
entity (`client`, `operator`, `aircraft`, `tripId`, `origin`/`destination`) are
the graph.

Where two modules are mutually referential, build the one that can stand alone
without the other and add the back-reference in the second pass. Never stub a
foreign key with a string "for now".

**Before adding a table, check the record does not already exist.** The
dependency rule cuts both ways: a module whose entity is already modelled
should be a *view*, not a second table. "Leads" looked like a new module and
was not — the scope puts lead source and stage on the client, so a leads table
would have been a duplicate client directory, drifting apart from the first
edit and splitting one person's history across two rows. Read the doc's data
model and the existing schema before the frontend's folder names convince you
otherwise.

**The second pass is not optional, and it is part of shipping the new module.**
A dependency that returns `fleet: []` or `totalFleet: null` while its dependant
does not exist is telling the truth. The day that module ships, the same empty
array becomes a *wrong answer* — the operator detail page says "No Aircraft in
Fleet" about an operator whose tails are in the database. So when a module
lands, go back through every module that points at it and fill in what they
were standing in for. Grep the dependencies for the empty arrays and nulls
their services return before calling the new module done.

### Shared by default — every feature, not just pagination

Pagination is the worked example, not the exception. **Anything a second module
will need lives in the shared layer**, and modules import it rather than
carrying their own copy: filtering, sorting, search, soft delete, audit
columns, status transitions, file upload, notifications, exports, date and
money handling, permission checks, error shapes, toasts, table state — all of
it, and whatever comes next.

- **Backend:** `src/common/` (and `src/core/` for infrastructure services).
- **Frontend:** `src/lib/`, `src/hooks/common/`, `src/components/common/`,
  `src/components/table/common/`.

The test before writing anything in a module folder: *would the next module
write this same thing?* If yes, it belongs in the shared layer — put it there
first, then use it. Do not write the private copy intending to lift it later;
that is how the two sort allowlists drifted apart.

**Extract on the second copy, not the first.** This does not license building a
framework for modules that do not exist — that contradicts "prefer the direct
implementation" above, and both rules are meant. Write it directly the first
time. The moment a second module needs the same thing, lift it into the shared
layer and move the first caller over in the same pass. Never leave two copies
in the tree, and never let a third exist.

**What stays module-private,** deliberately: the `where` and `select` of a
service (the row-level security boundary has to read clearly at its call site,
not hide inside a query builder), and a screen's own table, card and dialog
markup where the design genuinely differs. Everything else is shared.

### Fix a module when we reach it, not before

When a shared component or hook improves, **only the module currently being
worked on gets rewired.** Every other screen keeps using the old call signature
until its own turn comes round. Do not sweep the codebase to make them all
consistent, and do not treat an untouched module as unfinished work.

Most screens are still dummy-backed and will be rewritten anyway when their API
lands, so a sweep now is throwaway effort that touches dozens of files nobody
asked about and buries the actual change in the diff.

This makes **backwards compatibility a requirement of every shared change.**
A new prop on a shared component is optional, with the old behaviour intact
when it is absent — never a rename or a removal that forces callers to be
updated in the same pass. If a change genuinely cannot be made additive, say so
and ask before spreading it.

Mentioning that other modules still use the old path is fine, once. Fixing them
uninvited is not.

## Before building any module, read the frontend first

The frontend was built first and is the specification. Its dummy data, dialogs, filter dropdowns, table columns and tabs define the fields, the enums and the operations the API must support.

Read `Frontend/src/dummyData/<module>.js`, the store, the table components and the dialogs **before** writing the schema or DTOs. Where the UI and your schema disagree, that is a real finding — surface it rather than quietly picking one.

## Never display a number the data did not supply

**When a module is wired to its API, its dummy data is deleted in the same
pass** — the file in `src/dummyData/`, the imports, the store's copy of it, and
every placeholder value left behind in the components. A module is not done
while a screen can still render something that did not come from the server.

**Never invent a value to stand in for missing data.** No `||` fallback to a
plausible-looking literal, no pre-filled default in a form, no derived score.
If the API returns null, render an em dash, "Not rated" or "Not on file" — an
honest blank is always better than a confident wrong number.

This is not a style rule. The operators Overview tab ran the *safety
certification* text through `parseFloat`, got `NaN`, and fell back to `4.9` —
so every operator in the system displayed a 4.9/5 safety rating, in stars, that
no one had ever given them. The Add form pre-filled reliability with `"4.8"`,
so every operator created carried a rating nobody assigned. Both looked like
real data and neither was. On a charter desk, an invented safety score is the
kind of thing that gets someone hurt.

Two corollaries:

- **Render a field as what it is.** A star row is for scores and nothing
  else. On operators, `reliabilityRating` and `safetyRating` are the desk's
  own 0–5 ratings (safety became a number by the owner's decision, 8 Oct
  2026, as the Figma form) — so they get stars, **but only when someone
  entered one**: blank is "Not rated", never a default, never derived.
  `responseSpeed` is a word (Fast / Average / Slow), never stars.
- **A placeholder attribute is fine** — it is a format hint, greyed, and never
  submitted. A `value` or a default is not.

## Never store a figure beside the parts it is computed from

A total, a tax amount, a profit, a percentage — if it can be worked out from
columns the row already has, **compute it on read and do not store it.**

The day an edit moves one of the parts and the stored total does not follow,
the record contradicts itself and nothing on screen says which half is right.
On a charter desk that is money: a quote whose base price says $82,500 and
whose total still says $85,463 will be read down the phone by whoever opens it
first.

So `Quote` stores only what a person typed — base price, whether tax applies
and at what rate, the operator's cost, the extras — and `fetAmount`,
`extrasTotal`, `totalPrice`, `grossProfit` and `marginPercentage` are worked
out on every read, in **one place** (`quotes.pricing.ts`). The frontend never
re-derives them either; a second copy of the arithmetic in JavaScript disagrees
with the server the first time a rounding rule changes.

**The exception is a snapshot, and it is an exception on purpose.** "What
exactly did the client see on the 9th?" cannot be answered by recalculating —
a snapshot that recomputes from today's tax rate is not a snapshot. So
`QuoteVersion` writes every computed figure out in full and never updates one.
Redundancy is the point there; anywhere else it is the bug.

A trip's **profit** is gross profit less its **included** expenses (Ari Q6,
B13, 3 Dec 2026), computed in `priceQuote` from
`TripExpensesService.includedByTrip`, threaded through
`TripsService.pricedRows` with the credits — the one trip price lookup;
`profitByTrip` is its batched form for commissions. `tallyTrips`, Reports,
the Dashboard and every percent-of-profit commission read `profit`;
`grossProfit` stays for the trip's own money block. A new expense is
included by default. Expenses never appear on a client document, the
client portal, a merge field or a partner view.

## A broker's commission is copied at booking (A1, B14a, 3 Dec 2026)

- **Rates are append-only rows** (`BrokerCommissionRate`): own-lead %,
  Tribeca-lead %, management fee %, from an effective day **today or later**
  in the company zone — never back-dated, because a booking already made
  keeps the terms it copied; a past booking is corrected by overriding it.
  The rate in force on a day is `rateOn` in `commissions.rates.ts`: the
  greatest (effectiveFrom, createdAt) on or before it, so a second change
  for the same day replaces a scheduled one. A rate change, like a setting
  default, never rewrites a commission already raised.
- **Lead origin** is on the trip (`trips.leadOrigin`), set on the server from
  the client's lead source at every trip insert (`leadOriginFor`, our
  mapping, one table in `commissions.rates.ts`); null on trips booked before
  B14a ("Not set", never guessed).
- **The automatic broker commission** is `raiseForBooking`
  (`commissions.booking.ts`), run inside the trip's create transaction by
  `create` and `bookFromQuote`, and when a trip booked without a broker gets
  its first one. It copies the rate in force on the booking day (the trip's
  `createdAt` day): percentage for the origin, the fee, the origin and
  `rateId`. No broker, origin or rate → nothing (never a guessed rate);
  never twice (trip row locked, an existing live rate-copied row wins).
- **Management fee** comes off profit (after included expenses) before the
  broker's percentage, in `commissions.amounts.ts`; 0 is waived; refused on
  flat and custom rows.
- **Every change to how much a broker earns needs `COMMISSIONS · EDIT`
  ("Set rates & overrides") and a reason, and writes a `CommissionChange`**
  in the same transaction: a rate change, a booking's lead origin
  (`PATCH /trips/:id/lead-origin` — re-copies a PENDING, not-overridden
  commission from the same rate row; anything else is left and the answer
  says so), and a broker commission's percentage or fee (or any money term
  of a rate-copied row) — which sets `overridden`; refused once PAID. Only
  a figure that actually changes counts: an edit form's resent values are
  not an override. `CREATE` still raises and edits hand-raised rows.
  **A broker's final settlement is an override too** (B14a review, 4 Dec
  2026): changing or clearing `finalAmount` needs `EDIT`, `PAY` and a
  reason; the old and new final amounts are in the same permanent history.
  A broker basis/amount change cannot bypass it by clearing a percentage.
  Broker writes lock the trip then the commission and re-read the live row
  before checking PAID or copying the history's `before`, using the same
  trip lock as completion, lead-origin changes and B14b transfers.
  Zero-percent copied rates are valid on edit. Rate days use the company
  zone; new bookings use their stored `createdAt` day, not a clock read
  before insertion. Commission writes refresh trip and Reports caches.
- **Net profit** = profit after included expenses − every live,
  non-cancelled commission (`commissionCentsByTrip`, one query; an unvalued
  row makes it null). On the trip detail with `TRIPS · VIEW_MONEY`; in
  Reports through `tallyTrips`' optional commissions, with
  `COMMISSIONS · VIEW`. A broker reads only their own current rates; the
  schedule and the history are for `EDIT` holders, and both routes are
  `@StaffOnly()`.

A **reported** FET entry is frozen; corrections are `FetAdjustment` rows. An unreported entry is kept in step with its payment by `FetService` (Feedback B12a, 3 Dec 2026). Payment synchronization and its audit entries run in the payment transaction. Credits never create FET entries.

**A FET report is a snapshot** (Feedback B12b, 3 Dec 2026): `FetReport`
stores its lines, totals and entry count as generated and never recomputes
them — the same exception as `QuoteVersion`; only sends are added. Its
entries and corrections are marked reported **only when the mail server
accepts the email** (`MailOutcomes.sent`, after the worker writes SENT) —
stricter than `markSent`: LOGGED or FAILED marks nothing, and a resend
never moves an earlier date. A report already sent, or with an email
queued, cannot be archived. **FET reports carry no client names** (Ari
Q4): trip and invoice numbers identify each line. **Nothing sends to the
accountant automatically** (Ari, 19 Nov item 13); `FetService.generate`
is callable by a future job, which would still go through the compose
form's send.

**FET has three modes** (Feedback B12a): added (`fetEnabled=true`, `fetIncluded=false`), included (`true/true`) and not applicable (`false/false`). Itinerary countries determine applicability on creation; unknown country is domestic. Domestic added/included is presentation; an applicability override needs `FET · EDIT`. Included FET is extracted in `priceQuote` and is never revenue or profit.

A corollary for stats: when the total is derived, the database cannot `SUM` it.
Count in the service rather than summing the nearest column — summing
`basePrice` would report a figure that is neither the offer nor the revenue.

**The same rule holds for relational identity, not only money.** A record
that hangs off a trip and needs its aircraft, operator, route or passengers
does not get its own copy of those columns — it reads them through the trip
on every render. `Itinerary` (#12) is the example: its build form used to let
a broker type an aircraft and a route independent of whichever trip was
picked, and the day that trip was rebooked onto a different tail the document
would go on naming the old one, with nothing on screen saying which was
right. That is the stored-total bug wearing a different column. Read the
dependency's own fact through the relation instead; store only what nothing
else in the schema tracks. Expect this to recur for Schedule (#13) and Flight
Tracking (#14), which read the same trip facts a third and fourth time.

## A trip changes broker in one place (B14b, 4 Dec 2026)

`TripsService.transfer()` is the only writer of an existing trip's broker,
including the edit form's PATCH, first assignment and null unassignment.
TRIPS · ASSIGN transfers directly; TRIPS · EDIT without ASSIGN requests with
a note. Requests are closed by approve, decline, requester-only withdrawal or
system cancellation; the trip lock serializes decisions and broker changes.
Withdrawal is an own-request identity action, like marking one's notification
read, and remains possible after EDIT is removed. Other writes require their
catalogue action. A moved request is cancelled before approval returns 409.

Automatic, unpaid, non-cancelled broker commissions follow by default, using
the receiver's original-booking-day rates; missing rates retain copied terms
with a warning, and overridden terms stay. KEEP leaves ownership; SPLIT needs
COMMISSIONS · EDIT, distinct eligible brokers and shares totalling 100.
Paid, hand-raised and referral commissions never move. Share multiplication
stays exact through final cent rounding. Transfer/split history records all
changed money terms, and a transfer appears in both affected brokers' history.
The client stays unless explicitly reassigned with CLIENTS · ASSIGN through
`ClientsService.assignBroker` in the same transaction, with its own audit.

`TripTransfer` carries the four audit columns and no archive trail: it is a
request and decision retained as history, closed by status rather than removed.
It is mutable while pending, so it is not a write-once audit-column exemption.
The target is nullable only to record PATCH unassignment; direct/request DTOs
require a broker. Company time zone decides booking-rate and history days.

## Reimbursements are company overhead (A3, B15a, 4 Dec 2026)

A reimbursement never reduces a trip's profit or net profit and never appears
among commissions. Transactions reads its own OUT movement kind; Reports shows
its own cash line by payment date. Only the owning referral agent submits or
edits a PENDING / INFO_REQUESTED claim (`REIMBURSEMENTS · CREATE`, locked for
all staff, including the owner). The desk decides with APPROVE and pays with
PAY; a lower approval needs a note. One payment settles the approved amount;
undo retains its event. Writes are conditional; state changes and withdrawal
record an event and audit in the same transaction (an ordinary PENDING edit
needs only the audit unless it includes a response). Withdrawal archives without
inventing a sixth status; only the desk restores. Company-zone days govern
future dates and month/year totals. Decision notes are visible to the agent;
desk actors become “Tribeca Jets” in their history, with no desk metadata.

## Contract rules that apply to both sides

**Passenger weights and luggage are operator data: never on a client
document, the portal or a client merge field.** Staff forms may store and
show them; client quote and itinerary previews/PDFs and portal selects must
exclude them. Saved-passenger suggestions reuse the most recent trip's name,
date of birth, weight **and passport number** (developer's decision, 29 Nov
2026): they come only from trips the caller can already read, so reuse shows
nothing new. The picker list masks the passport to its last four; the full
number fills the row on pick, stays editable, and the form asks the broker to
check it is still current.

- **Enum values are the backend's `SCREAMING_SNAKE_CASE`**, on the wire and in the database. The frontend maps them to display labels at the edge; it never invents its own vocabulary (no `"Senior Broker"` on the wire when the enum says `SENIOR_BROKER`).
- **Every list endpoint is paginated** and returns `{ success, data, meta }` with a full `meta`. There are no unpaginated list endpoints.
- **Soft delete everywhere** (`deletedAt`). Historical data is never destroyed.
- **Auth is httpOnly cookies only.** No token is ever returned to, stored by, or read by the frontend.

## Every time is shown on a 24-hour clock — no exceptions (client's rule)

**The client works in military time throughout** — asked at the start,
forgotten until 19 Nov 2026, when the developer decided the format:
**`14:30`, with a colon**, never `2:30 PM`, never `1430`. It holds for
everything a person reads, with no exception: every screen, picker,
calendar rail, timestamp, email, merge field, PDF and WhatsApp reply.

- **Use `formatTime` in `lib/time.js` for times of day, `formatTimestamp` in
  `lib/archive.js` for timestamps, and `formatTime` in the backend's
  `email.merge.ts` for merge fields.** Nothing passes `undefined` as the
  locale and lets the browser pick: a US computer shows `2:30 PM`, and the same page then disagrees
  with itself across the desk.
- **A picker shows and accepts `14:30`.** The wire format was already
  `"HH:MM"`; now the label matches it.
- **The WhatsApp assistant is told to write times as `14:30`**, so the
  model does not reword a correct time into AM/PM.
- **AM/PM appearing anywhere is a bug.** Grep for `AM`, `PM`, `hour12`
  and `toLocale…(undefined` before calling a screen done.

## Postman collection

`Backend/postman/` is a deliverable, not a scratch file. Every endpoint that ships gets its entry in the same pass as the code.

- Folders and requests are **serial-numbered** (`01 Auth`, `02 Users`, `01 List users`) so the collection reads in execution order.
- Every request carries a **full, realistic success example** and **an example for every error it can return** (400 / 401 / 403 / 404 / 409 / 422 / 429), captured from a real run — not hand-written.
- **JSON bodies carry a comment to the right of the field**, never above it —
  a comment per line above doubles the height of every body and buries the JSON
  it describes. `postman/rewrite_body_comments.py` does this for the whole
  collection; run it after any builder script. A comment that introduces a
  *group* of fields stays on its own line.
- **Every query parameter is described**, including all pagination, sort and filter params, with its default and its bounds.
- **Enums and fixed-value fields are documented case-sensitively**, listing the exact accepted values.
- Verify with `newman` before calling the collection done. A collection that has not been run is not finished.
- **A builder must assert every captured status against the label it is writing.**
  A captured example is *not* an assertion — Newman runs the request and checks
  its test script, and never compares an example's name to the response stored
  in it. So `12 · Notes` shipped a `400 · Empty body` example holding a 200 and
  a `403 · Not the author` holding a 404, both because the request that
  captured them never provoked the error they were named for, and both invisible
  to a green run. The builder is the only place that knows the promised status
  and the received one at the same moment, so it raises on a mismatch rather
  than writing the lie (`build_notes_folder.py`'s `example()` is the pattern).
  **The fix is always the request, never the label.** A 403 example that
  captures a 404 usually means the account used cannot see the record at all,
  so the check it was meant to demonstrate was never reached — see the assigned
  broker in that builder.
  **Newman's sandbox is the runtime:** it does not accept top-level `await`
  or promise-style `pm.sendRequest`. Use `builder_common.script()` for async
  setup; it wraps the function and adapts the callback. A Python capture alone
  cannot verify a Postman script.
- **Auditing the whole collection for this is one pass over the JSON**, matching
  each example's leading status code against its stored `code`. Worth running
  after any builder change. Every builder now carries the check; 0 mislabelled
  as of 26 Sep 2026.
- **A builder places its folder with `collection_order.place_folder()`**, never
  by removing and `append`ing. Append moved whichever folder was rebuilt last to
  the end, so `10 · Quotes` sat after `13 · Client Credits` and the collection
  stopped reading in the order its serial numbers promise.
- **`rewrite_body_comments.py` runs from inside `postman/`**; it opens the
  collection by a relative path.
- **New builders import `postman/builder_common.py`** — the session,
  `example()` with its label check, `url()`, `status_test()` and
  `copy_folder_login()`. The older builders each carry a private copy; each
  moves over when its own folder is next rebuilt.
- **A folder that changes business data it does not own restores it exactly.**
  `14 · Charter Rates` saves the desk's real Midsize rate before changing it
  and writes the same figures back in its teardown — a Postman run must never
  alter a number the desk entered.
- **A builder writes everything its folder needs, including the folder
  login.** `11 · Uploads`' login had been patched in by hand after its builder
  ran, so the next rebuild silently produced a folder that 401'd when run
  alone. Copy it from an existing folder in the builder, as the notes and
  credits builders do.
- **Fixture paths are written with forward slashes** (`PurePosixPath`). A
  builder run on Windows otherwise writes `postman\fixtures\...`, which Newman
  cannot open anywhere else.
- **The label check reads the status wherever it sits in the name.** The
  Uploads examples are named `Success (200 · …)`; an audit that only looked at
  the start of the name skipped them, and one of them was a 403 label on a 200.
- **Capture and run against a second API with `MAIL_DRIVER=log` and its own
  Redis database** (`REDIS_URL=redis://localhost:6380/1`), never the one
  with a mail server: inviting and two-factor send email, and the 2FA
  examples read the code a log-driver API returns. The separate Redis
  database matters as much as the driver — the mail queue lives there, and
  on a shared one the everyday API's worker picks up the run's emails. Builders on
  `builder_common` take `POSTMAN_BASE` (e.g. `http://localhost:4100/api`);
  Newman takes `--env-var baseUrl=…`. Run Newman from `Backend/`, where the
  fixture paths resolve.
- **…and on its own database** (since 8 Oct 2026): a copy of the dev
  database, `tribeca_postman` (`pg_dump tribeca_jets | pg_restore` into it,
  then start the 4100 API with `DATABASE_URL` pointing there). The owner
  tests in the dev database, and every run leaves archived probes in its
  Archived tabs; on the copy they bother nobody. Refresh the copy after a
  migration.
- **A local Newman run needs `RATE_LIMIT_MULTIPLIER=20`** in `Backend/.env`
  for the fixed per-route limits that remain (refresh, activity, branding),
  which a full run can exceed. Sign-in is no longer one of them (15 Oct
  2026): only failures are counted, so a run's correct sign-ins never
  trip it. Never raise the limits themselves, and never the multiplier
  outside a developer machine.
- **A create body omits an optional field; it never sends `null`.** Create
  schemas refuse `null` (only an edit uses it, to clear). Document such a
  field as a comment line in the body — `// "aircraftId": optional · … —
  omit it rather than send null` — or Newman's own request 400s while the
  builder, whose Python payload omits it, captured a green example
  (10 Nov 2026: six folders).
- **`data` is a sandbox global** (iteration data): `const data = …` in a
  Postman script is a SyntaxError and the request never runs. Name it for
  what it holds. Likewise two snippets joined into one script must not both
  declare `const base`, and `CryptoJS` is a sandbox global too —
  `const CryptoJS = require('crypto-js')` broke the WhatsApp folder's
  signing script (19 Nov 2026); use it as is, or require it under another
  name. A mocked Postman runtime does not catch this; only Newman does.
- **A builder anchors on what the seed writes** — `broker@example.com`, any
  live operator, two distinct airports — never on a named demo record
  ("Mark", "Barry", "NetJets"). Five builders failed on the wiped database
  for exactly that (10 Nov 2026).
- **A script reads `pm.variables.get('baseUrl')`, never
  `pm.collectionVariables.get('baseUrl')`** (10 Nov 2026). Newman's
  `--env-var baseUrl=…` sets the environment, and only `pm.variables`
  resolves it; the collection variable is still `localhost:4000`. Fifty
  pre-request scripts read the collection variable, so every run "against
  4100" did its sign-ins, lookups and setup on the dev API and database —
  and looked green, because both hold the same accounts.
- **A Postman failure is made on a fresh probe address** (`probe-<random>@example.com`,
  no account), never on a seeded account — failures count towards a pause,
  and pausing `broker@` breaks every folder signed in as them for the next
  fifteen minutes.
- **A folder that creates a row archives it again in a teardown.** The run is a
  demonstration, not a data entry session. `03 · Clients` had no teardown and
  ended by *restoring* the client it created, so every Newman run left one more
  live "Marcus Reyes" in the directory — 26 of the 28 live clients were Postman
  debris before anyone looked. There is no hard delete by design, so archiving
  the probe is the correct end state: the debris sits in the Archived tab
  rather than among the records a broker works. `build_aircraft_folder.py` and
  `build_trip_requests_folder.py` are the pattern.
- **The teardown is its own last request, never a `pm.sendRequest` in the
  last test script.** Run alone, Newman can finish before such a call
  completes, and the probe stays live — ten "Q…" test airports sat in the
  airport picker that way (8 Oct 2026). `05 · Airports` and `06 · Operators`
  end with a `Teardown — archive the probe` request; move each older folder
  over on its review.
- **A folder must pass on its own, not only inside a full run.** Requests
  reference collection variables — `{{clientId}}`, `{{operatorId}}` — that
  earlier folders happen to set, so a folder run alone sends empty strings and
  fails validation. That reports a false failure to anyone debugging one
  folder, which is how a real failure gets ignored. Fetch what a request needs
  in its own pre-request script; `10 · Quotes` is the pattern.
- **Every request must pass on the second run, not just the first.** A request
  that mutates shared state has to be re-runnable. `04 · Set new password` sent
  a fixed new password, and the API refuses one identical to the current — so
  it passed on a fresh database and failed on every run after. A collection that
  only goes green after a reseed reports a false failure every other time, which
  is how a real failure gets ignored. Generate the value per run.

## Keep these files current

When an instruction lands that will still be true next week — a product rule, a
constraint, a correction of something you did wrong — **write it into the
relevant `AGENTS.md` in the same pass as the code**, without being asked twice.
Rules that live only in a chat log are rules the next session will break.

Judge by durability, not by emphasis. "Make the button blue" is a task. "Status
is never changed by a password reset" is a rule. When it is genuinely one task,
leave these files alone — a document that records everything is not read.

**`docs/MODULE_FEATURE_STATUS.md` is updated in the same pass as every module.**
It lists, per module, what is wired end to end and what is deliberately blank
until its dependency ships. Two edits every time a module lands: fill in the new
module's own two lists, **and go back through the modules that were waiting on
it** and move those lines from "waiting" to "working". That second edit is the
same second pass the build-order rule already requires — this file is where it
becomes visible, so a stale entry here means a dependant screen is still
rendering an em dash it no longer needs to.

**A feature removed or hidden is never dropped — it is logged.** Taking a
control off a screen rather than faking it (the "Download PDF" buttons, with
no PDF generator behind them) is correct, but it must land in that module's
"Waiting on a dependency" table in `MODULE_FEATURE_STATUS.md` in the same pass,
naming what was removed and what would bring it back. A feature that vanishes
from the screen *and* the record is a feature nobody builds.

## A setting is read by the module it governs

The Settings screens (#26) hold values that other modules use — default
markup, FET, quote validity and terms, lead stage, follow-up interval, the
idle timeout, company identity, reminder timing. **A setting does nothing
until the module it governs reads it**, so the work of a setting is spread
across the modules, not done once in Settings.

The map is in `docs/MODULES.md` → §26, "Which module reads which setting":
each setting, the module that reads it, and the value hardcoded today.

**Every time a module is built, reviewed or fixed:**

1. **Check the map for that module's rows.** If any exist, wiring them is
   part of the module, not a later task.
2. **Read the value from the settings** — on the backend inject the global
   `SettingsService` and `await settings.read()` when deciding (`current()`
   only inside a synchronous rule, like the idle limit); on the frontend
   a staff form reads `useDeskDefaults()`; `useSettings()` is for the
   Settings screens only (it needs Settings · View), and `useBranding()`
   is for anything public — and delete
   the hardcoded copy in the same pass (`0.075` in the quotes service, the
   letterhead's literal address). Two sources for one number drift, exactly
   as a second copy of the permission matrix would — which is why the
   `AUTH_IDLE_TIMEOUT_MINUTES` env var was deleted when Auth started
   reading the setting.
3. **A default seeds a new record; it never rewrites an old one.** Changing
   the default FET changes the next quote, not the quotes already sent — the
   same rule as a commission copying the agent's terms at creation.
4. **The server reads the setting when it decides.** A form may prefill from
   it, but the API applies it on create when the field is absent, so a
   caller that omits a field gets the setting, not a stale constant.
5. **The Settings API exists** (7 Oct 2026): `GET`/`PATCH /settings`, one
   row for the whole company (`company_settings`, held to `id = 1`). A new
   setting is a column, a field in `settings.dto.ts` and `settings.view.ts`,
   a line in the frontend's `SETTINGS_FIELDS`, and its row in the map.
6. **Mark the row ✅** in the map and move its line to "working" in
   `MODULE_FEATURE_STATUS.md`, in the same pass.

**The branding is public, and only the branding.** `GET
/settings/branding` and `/settings/branding/logo` need no session — the
sign-in page and every sidebar read them — so `brandingView` returns the
name, the logo's public address, contact details only while the company
shows them, and the document switches. Nothing else ever goes in it, and
the logo route serves only the one upload the settings name.

**The company's name and logo are never hardcoded.** The logo is
`BrandLogo` (with `fallbackSrc` for a screen drawn with its own built-in
mark); the letterhead is `TribecaLetterhead`, whose contact block is **all or
nothing** — name, website, email, phone and address while "Show company
contact block" is on, none of them while it is off (owner's rule); "<Company> Command Center" is
`useProductName()`; tab titles come from the root layout's template; emails
take `brand` from `MailService`. A new screen or email uses these.

**Emails and PDFs share one design system** (Feedback B5, 29 Nov 2026).
Colours, type scales and the single brand-font family constant live in
`Backend/src/common/brand/design-tokens.ts`. Every email composes the blocks
in `core/mail/mail.layout.ts`; every PDF composes the blocks in `common/pdf/`.
Do not add a module-private palette, shell, table renderer or font family.
The PDF font is embedded from `Backend/assets/fonts/` (with its OFL licence),
with Helvetica only as the missing-file fallback. Keep `assets/` in Docker.

**Every uploaded image reaches a PDF through `common/files/raster.ts`**, via
`SettingsService.readUploadRaster`: PNG/JPEG stay byte-identical; WebP,
first-frame GIF and AVIF become PNG; an invalid image is absent, never a PDF
failure. Email logos use the public branding route with `format=png` and
prefer the logo on dark, then the main logo, then the configured wordmark.
The email contact footer follows the same all-or-nothing switch as documents.
PDF metadata names the configured company, and every buffered page receives
its running header (after page one), contact footer and `Page x of y` in
`finalizePdf`; footer decoration must never create pages of its own.

**The settings row is not soft-deletable**, like users: it is one row that
is never created or removed by anyone, so it carries the four audit columns
and no archive trail. Every change is in the audit log instead.

**Configuration moves from the env into Settings, one item at a time**
(developer's direction, 20 Nov 2026). The WhatsApp assistant was the first:
eleven env variables became Settings › WhatsApp & AI. More will follow. When
an item moves:

- **The env keeps only what the server needs before it can read the
  database** — the database and Redis URLs, ports, `SETTINGS_ENCRYPTION_KEY`
  and the like. Everything a person should be able to change without a
  redeploy is a candidate for Settings.
- **A credential is sealed** with `SecretBox` (`common/crypto/secret-box.ts`)
  and **hidden by default**. A read returns `{ set, last4, masked }`. Only
  `POST …/reveal` shows the value, after a current-password check, with
  `Cache-Control: no-store` and an audit entry containing only the field name.
  Saving also requires the current password and records only field names.
  The role that owns the credential manages it (`@SuperAdminOnly()` for the assistant's).
- **The env variable is removed in the same pass** — from
  `env.validation.ts`, `configuration.ts`, `config.service.ts` and
  `.env.example` — so there is one source, never a fallback that drifts.
  A one-off import script carries the existing value across
  (`whatsapp:import-env` is the pattern), and the developer deletes the
  old line from their `.env`.
- **A test button** where the value talks to an outside service (OpenAI's
  and Meta's are the pattern), so a wrong key is found on the screen, not
  by a silent failure later.
- Its row goes in `docs/MODULES.md` §26's map, like any setting.

Two rules on adding settings:

- **Never add a setting nothing reads.** A new control on the Settings
  screen arrives with its row in the map, naming its reader. A toggle with no
  reader is a fake control.
- **Never make a system rule a setting.** Soft delete, the audit trail,
  notes timelines, import preview and history preservation are how this
  system works. A switch that turns one off is a way to lose data — which is
  why the Figma file's toggles for them were removed (6 Oct 2026).

## Communication

- Report what is actually true: if a check was skipped, say so; if tests fail, show the output.
- When something in the request conflicts with the code, say so in a sentence and keep building under a stated assumption.
- Do not re-explain work already described. Do not pad with recaps.

---

# Part two — Backend (NestJS 12, TypeScript, ESM)

Everything in part one applies here too.

## Trip completion and client lifecycle consequences (Feedback B3, 27 Nov 2026)

**A commission becomes EARNED in its trip's completion transaction, on every
completion path.** Both the trip status action and the last flight landing call
`commissions/commissions.completion.ts`'s `earnOnTripCompletion(tx, tripId,
actorId)`. Only live PENDING commissions move; each gets a `commission.earned`
audit row in that transaction. Reopening never reverses it. A payment method is
required when a commission becomes PAID or its method is cleared — never on an
unrelated edit, because commissions paid before B3 have none on file. The payout
reference belongs in the payee's view too.

**Open money warns before completion; it never blocks it.** The trip-scoped
preflight reads balances through Operator Payments and Receivables, hides
amounts without their respective View permissions, and retains warning flags.
An absent bill supplies no invented balance.

**An automatic client stage change is a timeline event in the same
transaction.** Booking records `client.stage_changed` with `via: booking` and
the trip reference. Marking a quote sent advances only earlier-stage leads to
QUOTED through ClientsService, with `via: quote_sent`; neither writes an event
when nothing changed. OTHER lead sources require their description and clear
it on a source change. An operator's `oaRequired` is true / false / null;
null means Not set and must never become No by default.

**An FBO is a record, not a string:** `AirportFbo`, picked per leg
(`TripLeg.departureFboId` / `arrivalFboId`); absent on a leg falls back to
the airport's default.

## This is not the Nest/Prisma you know

Version specifics that break habits learned from older releases:

- **ESM.** `"type": "module"`, `moduleResolution: nodenext`. **Every relative import ends in `.js`**, even though the source is `.ts`. Top-level `await` is available.
- **Two services that import each other cannot name each other's class as a constructor type.** Decorator metadata evaluates the type when the file loads, and under ESM the other class is not defined yet: `ReferenceError: Cannot access 'X' before initialization`, and the API does not start. Type the parameter `Pick<X, 'methodA' | 'methodB'>` and inject it with `@Inject(forwardRef(() => X))` (`TripsService` ↔ `ClientCreditsService` ↔ `TripExpensesService` are the pattern). Unit tests never load the app this way, so this is invisible to `npm test` — B11 shipped it and nothing started until B13's review (3 Dec 2026). **A review starts the API** (`node dist/main` against the throwaway copy) before calling a batch done.
- **vitest + oxlint**, not jest + eslint. `npm test` runs `vitest run`.
- **Prisma 7.** Driver adapters are mandatory (`@prisma/adapter-pg`); config lives in `prisma7.config.ts`; the generator is `prisma-client` (emits TypeScript into `src/generated/prisma/`, which is **generated — never edit it**). The schema is a **multi-file folder**, `prisma/schema/*.prisma`, one file per domain. Enums are emitted as const objects, so import from `generated/prisma/enums.js` and use `UserRole.ADMIN`, never a string literal.
- **`@nestjs/throttler` and `nestjs-zod` do not support Nest 12.** We hand-roll `RateLimitGuard` and `createZodDto`. Do not add either package back.
- **Zod 4.** `z.email()` / `z.uuid()` are top-level. `.innerType()` does not exist — structure schemas so you never need it.

## Validation

DTOs are Zod schemas wrapped in `createZodDto` (`src/common/dto/zod-dto.ts`), enforced per-route by `ZodValidationPipe`.

**There is no global `ValidationPipe`, and you must not add one** — it strips properties off Zod-backed DTOs because they have no `class-validator` metadata. This has bitten us once already.

### Never build an update schema with `.partial()`

**`.partial()` does not remove `.default()`.** It makes a field optional on the
way in and then fills the default on the way out, so every absent defaulted
field arrives at the service carrying a value — and the service writes it.

This was live in Clients. `PATCH { phone }` parsed to `{ phone, type: DIRECT,
status: LEAD, leadSource: DIRECT, leadStage: NEW, priority: MEDIUM, labels: [],
preferences: {} }`. Scheduling a follow-up demoted a VIP travel agent to a
brand-new direct lead and erased their labels and travel preferences. Nothing
in the UI showed it, because the big edit form happens to post every one of
those fields; only the small single-purpose dialogs — follow-up, convert,
assign broker — triggered it, which is exactly the set nobody tests.

**Write the update schema out as its own `z.object({ ... })`, every field
`.optional()`, no defaults.** Aircraft, Operators, Airports, Users and Trip
Requests all do; Clients was the one that did not. Duplicating the field list
is the cost, and it is worth it — `.partial()` looks like it means "everything
optional" and does not.

A default belongs on **create** only. If a value must exist, the column's
database default is the backstop, not the update DTO.

### A field the DTO accepts must be in the select

If `create`/`update` will store it, the response must return it. A field that
is written but never read is invisible to the UI and, worse, invisible to the
**edit form**, which prefills from that response: it reopens the field blank
and posts the blank back.

Clients accepted `notes`, `preferences` and `birthday` and returned none of
them, so the detail page said "No internal notes on file" about a client whose
notes were in the database.

**Grep the DTO against the select whenever either changes.**

### One select per model, and the detail view extends the list's

`findOne` uses `select: <MODEL>_DETAIL_SELECT`, which spreads
`<MODEL>_LIST_SELECT` and adds what only the detail page needs.

**Never use `include` for a detail read.** `include` returns every scalar plus
only the relations it names, so it silently drops the ones it does not —
Clients' `findOne` returned a bare `homeAirportId` while the list returned the
airport row, and the detail page rendered "—" for the home airport of every
client that had one, then cleared it on the next save.

### The detail endpoint loads archived rows; writes do not

`findOne` must not filter `deletedAt: null` — the Archived tab links to these
pages, and filtering here lists a row and then 404s it when someone clicks
through. Writes keep the filter through a separate private `findLive`, so an
archived record still cannot be edited or re-archived.

Users is the exception, because it has no archive/restore at all.

## Authorization: three distinct layers

Keep them separate. Collapsing them is how row-level leaks happen.

1. **Authentication** — `JwtAuthGuard` is global. Routes are private by default; `@Public()` opts out. Failing closed is deliberate.
2. **Capability** — `@RequireAccess(Module.X, Action.Y)` + `AccessGuard`, against the person's own set (the catalogue in `access.catalogue.ts`, role limits in `access.roles.ts`), and identity checks by stored role. `@StaffOnly()` excludes referral agents. `@SuperAdminOnly()` protects the WhatsApp assistant's credentials and verified phone, which belong to the Super Admin. Add an action to the catalogue, never an ad-hoc role list on a controller.
3. **Row-level scope** — **always in the service layer**, never in a guard. A guard cannot scope a `findMany`. Use `reachOf(user.access, Module.X)` to decide between `ALL`, `OWN` and `ASSIGNED` and build the `where` clause from it.

**Return 404, never 403, for a record the caller may not see.** A 403 confirms the row exists and turns any ID into an oracle. 403 is only for "this action is not available to your role at all" — a capability failure, not a row failure.

## Every model carries the same four audit columns

Non-negotiable, on every model in every module:

```prisma
createdAt   DateTime @default(now())
createdById String?  @db.Uuid
createdBy   User?    @relation("<Model>CreatedBy", fields: [createdById], references: [id], onDelete: SetNull)

updatedAt   DateTime @updatedAt
updatedById String?  @db.Uuid
updatedBy   User?    @relation("<Model>UpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)
```

- **Set them from the session, never from the request body.** An audit column a
  caller can supply is not an audit column. Services write
  `createdById: user.id` on create and `updatedById: user.id` on *every* write,
  soft deletes included.
- **Nullable, with `SetNull`.** Seeded and imported rows have no creator, and
  removing whoever made a change must never destroy the record of it.
- **Distinct from business relationships.** `assignedBrokerId` says who owns a
  client; `createdById` says who typed it in. Reassignment must not rewrite
  history, so never reuse one for the other.
- Adding them to an existing table means **backfilling in the migration**, not
  dropping and recreating. See
  `20260915142333_add_created_by_updated_by_audit_columns`, which carries the
  old invitedBy values across rather than losing them.

**Nine models are exempt, and these nine only** — each is a record that is
written once and never edited, so an `updatedBy` would have nothing to say:

- `AuditLog` — it *is* the audit trail; its actor is `actorId`.
- `QuoteVersion` — a frozen snapshot; carries `createdAt`/`createdById` and
  nothing that could change.
- `RefreshToken`, `VerificationCode` — session machinery, owned by the user
  row they hang off, rotated or consumed rather than edited.
- `EmailMessage` (#21) — an email as it was sent; `createdById` is the
  sender. It has no archive trail either: an email cannot be unsent. Its
  content is never edited; only the mail worker moves `status` on from
  QUEUED, which is the system reporting delivery, not a person's edit.
  `markedSent` (B6) is written once, in the send, as the receipt of what
  the email marked sent — still not a person's edit.
- `FetReportItem` (B12b) — which entry or correction a FET report
  contained; written once with the report, never edited, and kept when the
  report is archived. `createdAt`/`createdById` only.
- `BrokerCommissionRate` (B14a) — a broker's rates from a day onwards,
  append-only: a change is a new row, never an edit, and nothing is
  archived. A2 asks for a commission history nobody can change.
  `createdAt`/`createdById` only.
- `CommissionChange` (B14a) — the permanent history of every rate change,
  booking override and lead-origin change (A2), written in the same
  transaction as the change and never edited or archived.
  `createdAt`/`createdById` only. Nothing in the code updates or deletes
  either table (`commissions.rates.spec.ts` greps for it).

- `ReimbursementEvent` (B15a) — the permanent claim history shown to the agent,
  written once in the change's transaction and never edited or archived,
  including after payment undo or withdrawal. `createdAt`/`createdById` only.

A tenth exception needs a line here, with its reason, in the same pass.

## Account status is administrative, and `INVITED` is not a decision

`UserStatus` has three values but only two are settable by a person:

- **`INVITED`** is where an account is born, and it leaves exactly once — on
  its own. Since 3 Dec 2026 (Ari Q15), **the invitee sets their own password
  through a single-use invitation link**, valid for **7 days**. Redeeming it
  promotes `INVITED → ACTIVE`, audited as `user.invitation_accepted` with
  `via: link`. Resending a pending invitation invalidates its earlier link.
  First-sign-in promotion (`via: first_sign_in`) survives only for legacy
  invitations sent before Feedback B9. The existing code-based forgot-password
  flow remains available and still activates an invited account on completion.
  Nothing else may write `INVITED`: the update DTO's enum excludes it, and the
  service refuses any status change on a row that is still `INVITED`.

  **An administrator may send a reset link (24 hours) or require a password
  change** through `USERS · RESET_PASSWORD` (Super Admin; optional for Admin,
  locked for the other roles). Sending a link leaves sessions open; redeeming
  it ends every device, clears the requirement, and never activates an INVITED
  account or lifts a suspension. Requiring a change sets
  `passwordChangeRequired` and ends every session. On the next sign-in the
  server refuses every authenticated route except `/auth/me`,
  `/auth/change-password`, `/auth/logout`, and `/auth/activity` until the password
  changes; public routes keep their own checks. The WhatsApp assistant also
  gives no reply while the requirement is set. Both password-change flows and
  code-based reset clear it. PATCH cannot set it.

  **Passwords are never shown, returned or logged.** Link tokens are random
  32-byte secrets; only SHA-256 hashes are stored, and no token is returned in
  an API response or written to an audit event or application log. The sole
  development exception is the log mail driver's email body, which contains
  the link. Never add a token-returning debug endpoint.

  **A mistaken invitation is withdrawn, not suspended** (7 Oct 2026):
  `DELETE /users/:id/invitation` deletes the row permanently and frees the
  address — see "Nothing is ever permanently deleted" for the limits. Do
  not solve it by loosening the status guard.
- **`ACTIVE` / `SUSPENDED`** are an administrator's call, made through
  `PATCH /users/:id` by a `MANAGE_USERS` holder, and nothing else.

**Neither a password reset nor a sign-in is a route around a suspension.**
Both promotions above are narrow by design — they fire only when the current
status is `INVITED`, and sign-in refuses `SUSPENDED` before it gets there.
A suspended user who completes a reset stays suspended, including when the code
was issued before the suspension landed. Any future flow that sets a password
inherits this rule.

The frontend mirrors it rather than re-deciding it: the status control is absent
for a pending invitation and offers only Active/Suspended otherwise.

## Nothing is ever permanently deleted

There is **no hard delete anywhere in this system, with one exception: a
pending invitation** (below). Removing a record archives it; it can always be
brought back. Every
soft-deletable model therefore carries six columns, not one:

```prisma
deletedAt    DateTime?
deletedById  String?   @db.Uuid   // who archived it
restoredAt   DateTime?
restoredById String?   @db.Uuid   // who brought it back
```

`createdBy`/`updatedBy` never capture removal — an archived row's `updatedBy`
is whoever last *edited* it — which is why `deletedBy` is its own column.

Use the shared pieces in `common/database/archive.ts` rather than rebuilding
any of this: `archiveQuerySchema`, `archiveFilter`, `ARCHIVE_SELECT`,
`ARCHIVE_ACTOR_SELECT`, `archiveData`, `restoreData`.

- **One list endpoint serves both halves.** `?archived=true` returns only
  archived rows; the default returns only live ones. A separate `/archived`
  route would duplicate every filter, sort and pagination param, and the two
  would drift the first time one gained a column.
- **`archived` uses `z.stringbool()`, never `z.coerce.boolean()`.**
  `Boolean("false")` is `true`, so the old `includeDeleted` param did the exact
  opposite of what it was asked on every `?includeDeleted=false`.
- **Restore clears the deletion stamp and touches nothing else.** A create that
  quietly revives an archived row is not a restore — it overwrites every stored
  field with whatever the form sent. Creating and restoring are separate
  intents and get separate endpoints.
- **Select the archive actors on the list, not just the detail.** The Archived
  tab has a "Removed By" column and the live list shows a "Restored" badge.
- **`findOne` must not filter `deletedAt: null`.** The Archived tab links
  straight to the detail view, so excluding archived rows there lists a record
  and then 404s it. Return it with its archive trail and let the UI decide what
  to offer. (The list is the opposite: it filters by `?archived=`.)
- **A module that references another stores its id, never its name.** When
  Clients was built, Airports did not exist, so `homeAirport` held an ICAO
  string; the moment Airports shipped that became a column pointing at nothing
  the database could check. It is now `homeAirportId`, a real foreign key,
  backfilled in the migration by matching each stored code to its airport row.
  Expect to do this whenever a dependency lands after its dependant — and check
  the row exists in the service, so the form gets a named 400 rather than a
  bare P2003.
- **Never an ad-hoc `@Roles(...)` list on a controller.** The permission
  catalogue is the source of truth. Where a rule is finer than a route — a
  broker reaches only their own records — enforce it in the service with
  `reachOf(user.access, …)`, which keeps the bulk routes and the single route
  on one rule instead of two.
- **Validate a foreign key only when it is actually changing.** Edit forms
  resend every field, so re-checking unconditionally means a record whose
  dependency was archived later can no longer be edited at all — changing an
  aircraft's notes returned "That operator does not exist" about the operator
  it already had. Compare against the stored value first. And say *archived*
  when it is archived: that is a different problem from a mistyped id, and the
  fix is different too.
- **Archiving a trip archives its open system tasks in the same transaction.**
  The task's `systemKind` identifies workflow tasks. They carry the trip's
  archive time and actor. Restoring the trip restores the system tasks
  with that archive stamp.
- **A restore returns 200, not 201.** `@Post(':id/restore')` needs an explicit
  `@HttpCode(HttpStatus.OK)`, because Nest gives every POST a 201 and a restore
  creates nothing — it clears a deletion stamp on a row that existed all along.
  All four modules drifted into 201 while the Postman collection documented
  200; the collection was right.
- **Bulk delete gets a matching bulk restore.** Same `bulkIdsSchema`, same
  `bulkResult`, same partial-success rule — `POST /<resource>/bulk-restore`.
  Read `affected` rather than `deleted`, which is kept only as an alias for the
  existing delete callers.
- **Withdrawing a pending invitation is the one permanent delete**
  (owner's decision, 7 Oct 2026): `DELETE /users/:id/invitation`, only while
  the account is still `INVITED` — the invitee never signed in, so there is
  no history to lose, and the address is freed for a correct invitation.
  It is refused (409, naming them) while anything is attached — clients,
  trips, quotes, tasks, referrals, commissions, documents in their folder —
  because most of those links would silently clear on delete and the folder
  would be deleted with the row. The audit log keeps `user.invitation_withdrawn`.
  Never widen this to an account that has signed in; suspend it.
- **Users are not soft-deletable at all.** The Users module has no archive
  `DELETE` and no `restore`, its query DTO has no `archived` param, and the `users` table
  carries no archive trail — suspending an account is the way out, which is a
  status change through `PATCH /users/:id`. `users.deletedAt` survives as a
  database-level kill switch (auth refuses a stamped row a session) and hides
  the handful of rows archived before the feature was withdrawn; nothing writes
  it. Every *other* soft-deletable model follows the six-column rule above.

## A seed lookup filters `deletedAt: null`, like every other query

`prisma/seed.ts` finds its anchor rows by natural key — an email, a summary
line — and **testing archives rows**. An archived row still matches on summary,
so a seed that forgets the filter hangs its new records off a removed parent.

This happened: the sourcing seed found an archived `TripRequest` and attached
three operator quotes to it, then the quotes seed did the same. Nothing looked
wrong — the rows existed, the API returned them — until a board showed two
quotes whose enquiry was in no list at all, and Postman's `04 · Ask an
operator` started failing with "that request does not exist".

Add `deletedAt: null` and an `orderBy` to every seed lookup, so re-running the
seed on a database that has been worked in picks the same row every time.

**A seed anchors only on rows the seed itself creates — never on Postman
debris.** The operator-quote seed named "Solairus Aviation", an operator that
existed only because a Postman run had created it. On any database Postman had
touched it worked; on a fresh one it silently wrote nothing, and the summary
line still printed "3 operator quotes" because the number was a literal. So:
look up by a natural key the seed writes, and **count** what it wrote rather
than printing a figure.

**The seed never runs in production.** It is a development fixture: eleven
accounts on `example.com` sharing the public password `ChangeMe123!`, plus invented clients and
enquiries. Production's first account comes from `npm run
db:bootstrap-admin` (`prisma/bootstrap-admin.ts`), which creates one
SUPER_ADMIN and refuses an email that already exists rather than resetting it.
Production runs on Dokploy on the Hostinger VPS — one domain, Traefik routing
`/api` to the API — guide in `docs/DEPLOYMENT-VPS.md`.

## The permissions ship with the session

`GET /auth/me` returns `permissions`, the person's own set (see "Permissions
are per person"), so the frontend can stop offering actions the guard will
refuse. A role seeing Edit and Remove on every row and collecting a 403 toast
reads as a broken app rather than a permission boundary. (It also returned the
old role matrix as `matrix` until that was deleted on 10 Nov 2026.)

**This is not an enforcement point and never can be.** It travels to a browser,
where anyone can edit it. Every route still checks the same set server-side.
Shipping it from here rather than letting the frontend re-derive it from `role`
is the whole point: a second copy in JavaScript drifts the first time a
default changes, and it drifts silently.

## Numbers that a form can leave blank

`z.coerce.number()` is a trap on anything a form touches: `Number('')` is **0**,
so an empty Latitude box arrives as a valid coordinate and an empty rating
stores 0 out of 5 — both indistinguishable from a deliberate zero.

Use `requiredNumber` / `optionalNumber` / `nullableNumber` from
`common/dto/numbers.ts`. And keep required-ness honest: the API's required
fields and the form's `required` attributes and its "(Optional)" labels must
say the same thing, or the form promises one contract while the server enforces
another.

## `z.coerce.date()` is the same trap as `z.coerce.number()`

Its input type is `unknown`, so it accepts `true` and `0` as 1 January 1970 and
`""` as an Invalid Date, exactly as happily as a real timestamp. Clients used it
for `birthday` and `nextFollowUpAt`, so a stray boolean stored a 1970 birthday
that nobody typed.

Use the helpers in `common/dto/dates.ts`:

- **`calendarDate`** for a day the user names — a birthday, a departure date, a
  quote deadline. It stores midnight UTC against a `@db.Date` column, so the
  14th does not render as the 13th west of Greenwich.
- **`timestamp`** for a moment — a follow-up time, anything with a clock on it.

There is a second reason beyond validation: **`unknown` cannot be expressed in
JSON Schema**, so a `z.coerce.date()` field documented itself as `{}`, Swagger
read a typeless property as a reference to a class that does not exist, and the
entire `/api/docs` page 500'd with a bogus "circular dependency". A DTO that
cannot describe itself takes the documentation down with it.

## DTOs document themselves — never hand-write OpenAPI metadata

`createZodDto` derives the OpenAPI schema from the Zod schema with
`z.toJSONSchema`, and publishes it through `_OPENAPI_METADATA_FACTORY` — the
same hook the Swagger CLI plugin generates, which is why no plugin is
configured. Add a DTO and it is documented: types, bounds, defaults, enums and
required-ness, all from the one schema that also validates.

`io: 'input'` is deliberate. Several DTOs transform on the way in, and the
*output* is what the service sees, not what a caller sends — documenting the
output would tell everyone to post a JavaScript `Date`.

Responses are derived too, in `common/openapi/describe-responses.ts`, which
reads the **same `@Public()`, `@RequireAccess()` and `@StaffOnly()` metadata
the guards read**. So the documented 401s and 403s cannot drift from what is enforced, and
95 routes cost no `@ApiResponse` decorators at all. Add a route and its error
catalogue appears with it.

Two things still belong on the controller by hand: `@ApiOperation` — the
summary and the *why*, which no schema can infer — and any response a route
returns that the rules above cannot see.

**A hand-written `@ApiResponse` silences Nest's default success response.** Nest
injects the implicit 200/201 only when a controller declares *none* of its own,
so the moment a route documents its 403 by hand it arrives at
`describeResponses` with no success entry at all — and would be published as an
operation that can only fail. That is why the success code is reconstructed
there from `HTTP_CODE_METADATA` the same way Nest picks it, rather than read
off the document. Five Files routes were briefly published that way; the fix is
in the derivation, so nothing has to be remembered at the call site.

## Uploads are one global surface, addressed by content

**There is exactly one way to put a file into this system:**
`POST /api/uploads/image` and `POST /api/uploads/document`. Both return a
**URL**, and the record being edited stores that URL in a column. Nothing in
the upload path knows what a file is *for*.

This replaced a `FileObject` table keyed by a `FileCategory` enum, and the two
reasons it had to go are worth keeping, because both are easy to re-introduce:

- **A category was required at upload time**, which made it impossible to
  attach a photograph to a record that did not exist yet. That is the ordinary
  shape of a create form: pick the picture, then save. Uploading first and
  storing the returned URL in the form payload is what makes that work.
- **Every new upload button needed a new enum value and a migration.** A
  *purpose* — "tax form", "id proof", "brochure" — is not a kind of file. Only
  `image` and `document` are, and those two are settled.

Three rules hold on top of that:

- **The URL stored is relative** (`/api/uploads/<id>`), never absolute. An
  absolute URL captured at upload time embeds whatever host was running then,
  so every row written in development points at localhost for ever, and a
  domain change or a move to a CDN strands every file already uploaded.
  **Enforce it with `uploadUrl`** (`common/dto/uploads.ts`) on every DTO field
  that stores one — `uploadUrl.optional()` on create,
  `uploadUrl.nullable().optional()` on update. A bare `z.string()` let
  `Quote.exteriorImageUrl` take absolute URLs and links to other hosts: images
  this API never sniffed, served from somewhere nobody chose.
- **Storage is content-addressed**: `images/<sha256>.png`,
  `documents/<sha256>.pdf`. Identical bytes always resolve to the same object,
  so a re-upload overwrites a file with itself instead of filling the disk.
  **There is deliberately no date folder** — a date would put the same bytes in
  two places on two days and defeat the deduplication the key exists to
  provide.
- **Deduplication is scoped to the uploader.** Re-uploading returns the
  existing row with `deduplicated: true` and writes nothing. It is per-user
  because a globally shared row makes one person's delete a side effect on
  another person's record. Per-user costs one row and no bytes, since the
  object is shared anyway.

The upload routes carry **no permission decorator**, and that is deliberate:
every write these files attach to is already guarded by the permission for
*that* record. A broker who cannot edit an aircraft cannot save a photograph
onto one, whatever they managed to upload. Reads still need a session —
`JwtAuthGuard` is global — so there is no unauthenticated path to a stored
object.

## A `StreamableFile` must never be wrapped by the response interceptor

`TransformInterceptor` puts every response in `{ success, data, meta? }`. A
`StreamableFile` is not a payload to describe — it *is* the body — so wrapping
one serves `{"success":true,"data":{"options":{},"stream":{}}}` where a PNG
should be.

**The failure is invisible to the obvious test.** The status code is 200, the
`Content-Type` says `image/png`, the `Content-Disposition` is right, and only
the bytes are wrong. The old download route shipped like this and was "verified"
by checking exactly those headers. Any test of a streaming route must compare
the returned bytes against the file that was uploaded.

## Uploads: never trust the content type a caller sends

A multipart part's `Content-Type` is chosen by whoever sent it. Store it and the
download route will one day hand a browser exactly what an attacker picked —
`text/html` on a file the desk believes is a PDF is a script running on the
API's own origin, with the session cookie attached.

**Read the type from the bytes** (`common/files/file-signature.ts`) and store
*that*. The sender's header settles exactly one question: whether text is
`text/plain` or `text/csv`, which are the same bytes and differ only in intent.

**A document is one of a fixed list** (since 30 Oct 2026, confirmed by
the developer 25 Nov — it replaced the 6 Oct "any file" decision after QA
filed a `.exe` into the vault, which holds passports and IDs): PDF, DOCX,
XLSX, text, CSV, and the photo types (JPG, PNG, WebP, GIF, AVIF) for
scanned IDs — each sniffed from the bytes. Anything else is refused,
and executable and script extensions are refused by name as well
(`BLOCKED_EXTENSIONS` in `uploads.rules.ts`). `acceptsAnyFile` is false for
both kinds; the `application/octet-stream` path in `storedContentType`
stays only for a kind that sets it. Never widen the list without the
owner's say.

**Images stay strict**, because images are served `inline`: only sniffed
JPEG, PNG, WebP, GIF and AVIF (since 7 Oct 2026). SVG is never an image — it executes script — and
legacy OLE2 and archives are never *recognised* as their own type, because
nothing can tell them apart without trusting the sender.

Then serve defensively too: `X-Content-Type-Options: nosniff` on every
response, and `Content-Disposition: inline` **only** for images. Everything else
downloads.

**The filename is a label, cleaned once** by `cleanFilename`
(`common/files/filename.ts`): multer decodes it as latin1 (so it is re-read
as UTF-8), a client may send a path, and the column is 255 characters. Never
store `originalname` raw.

**Three size limits are one number.** `maxBytes` in `uploads.rules.ts`
(15 MB image, 25 MB document), `UPLOAD_LIMITS` in `FileUpload.jsx`, and
`proxyClientMaxBodySize` in `next.config.mjs` — Next buffers a request
through its server only up to that size and cuts the rest, so a limit raised
on the API alone fails every larger file with a 500. Change all three.

**Storage is configured completely or not at all.** With `STORAGE_DRIVER=auto`
a partial S3/R2 set refuses to start; it used to fall back to local disk,
which on a container is lost on the next deploy. The bucket stays private —
every file is served through `GET /uploads/:id` and its read rule.

## Who may read a file is two columns, never a category

An earlier design gave every file a required `category` and made that category
decide who could read it. It was removed — see "Uploads are one global surface"
above — and what replaced it is two columns on the upload row:

- **`visibility`** — `PUBLIC` (any signed-in user) or `PRIVATE`.
  **It defaults to `PRIVATE`**, and that direction is the whole point: failing
  closed means the mistake is "the brochure needs a flag", which somebody
  notices in a minute. Failing open means a 1099 was readable by every
  signed-in user and nobody noticed at all.
- **`ownerUserId`** — one extra person who may read a `PRIVATE` file, beyond
  its uploader and an administrator.

That second column is an *access-control* fact, not a purpose, and the
distinction is what keeps this from becoming categories again. It answers "who
may open these bytes", which is a property of the file. It does **not** say
what the file is for; the record holding the URL says that.

It is also what makes a personal folder a **query rather than a second table**:
the client's "folder for each broker" is `GET /uploads?ownerUserId=<id>`. So
removing a document and removing the file are one act, with no join row to keep
in step.

**"An administrator" is SUPER_ADMIN or ADMIN by stored role**
(`isAdministrator`, in `roles.ts`), never a per-person permission. Both read every file, private or not.

**Removing or restoring is narrower than reading** (`mayManage`): the
uploader or an administrator. Reading is wide — anyone signed in opens a
PUBLIC photo — and removing a file makes it stop serving on every record
that stores its URL, so "may read" as the rule let any broker take the
aircraft photos and brochures off the system. The person a document is
filed about may read it, not remove it. A caller who cannot read the file
gets 404; one who can read but not manage gets **403**, since the file is
already visible to them.

Three rules follow:

- **The rule lives in `modules/uploads/uploads.access.ts`, as pure functions.**
  A security rule that can only be exercised by starting a server and logging
  in as three different people is a rule that quietly stops being exercised.
- **`mayRead` and `visibilityWhere` are one rule written twice** — one for a
  row, one for a `findMany` — so they are side by side in that file, and a test
  walks every combination asserting the SQL admits exactly what the row check
  admits. A list that shows what a fetch refuses is the same leak, arriving a
  page earlier.
- **Failed reads answer 404, not 403** — including on remove. A 403 confirms
  the file exists, which turns a list of user ids into a register of who has
  been paid.

**Deduplication is keyed on `(uploadedById, checksum, kind, ownerUserId,
visibility)`.** All five matter. Without the owner, filing the same PDF for
Mark and then for Barry returns Mark's row and puts one document in two
people's folders. Without the visibility, publishing a file that was uploaded
privately silently reuses the private row. `label` is deliberately excluded:
the same bytes filed about the same person is a duplicate whatever it is
called.

## Archiving a file never touches the bytes

`deletedAt` on the row, and the object stays in storage exactly where it was.

There is no permanent delete in this system, and a restore that cannot hand
back the same bytes is not a restore — it is an empty row wearing a filename.
Deleting the object on archive would quietly turn the Archived tab into a list
of documents nobody can ever open again, and nothing on screen would say so.
Storage is the price of the promise the rest of the system already makes.

The same reasoning runs the other way on upload: **write the bytes first, then
the row.** A failed insert leaves an unreferenced object in the bucket, which is
invisible, harmless and findable by `driver` plus key prefix. The opposite order
leaves a row pointing at nothing. Given a choice between an orphaned blob and an
orphaned row, the blob is the one that cannot lie to anybody.

## A polymorphic subject is checked by the module that owns it

A `Note` hangs on a `subjectType` + `subjectId` rather than a `clientId`,
because Trips will want the same timeline and a second table would mean two
note systems with different columns, different permissions and two screens to
keep in step. One enum value and three lines in `notes.subjects.ts` is the
whole cost of a new subject.

The price is a column no foreign key can check, and **that check belongs in the
owning module's service, never re-written locally.** `NotesService` calls
`ClientsService.subjectRef(user, id)`, which applies the same broker scope
clients apply everywhere else — so *"you may read this note if you may read its
client"* is true rather than merely intended. A `where` clause copied into the
notes module would be the copy that drifts the first time the client scope
changes, and it would drift silently.

Three rules follow, and they generalise to anything polymorphic:

- **Every entry point resolves the subject first** — list, timeline, read,
  write, withdraw, restore. A note's own id says nothing about who may read it.
  Reading it and *then* deciding is a leak that already happened.
- **404, not 403, for a subject the caller cannot see.** Same reason as
  everywhere else: a 403 confirms the record exists.
- **The capability check moves one layer in, and the controller says so.**
  Which permission applies depends on `subjectType`, which is a value in the
  query string — a `@RequireAccess` decorator cannot see it. So these
  routes carry none, exactly as the upload routes do, and both record why at
  the top of the controller. This is the only sanctioned reason to omit one
  on a signed-in route; the WhatsApp webhook (below) has no session at all.

## The WhatsApp assistant is one Super Admin with verified phones, signed by Meta

The Super Admin runs the CRM over WhatsApp (16 Nov 2026, plan in
`docs/WHATSAPP_AI_INTEGRATION.md`). `POST /api/webhooks/whatsapp` is
`@Public()` because Meta has no session; what stands in for one:

- **Every post is refused (401) unless `X-Hub-Signature-256` is the app
  secret's HMAC of the raw bytes** (`rawBody: true` in `main.ts`). Never
  verify against a re-serialised body — it fails on real traffic and passes
  every hand-made test.
- **Settings › WhatsApp & AI belongs to the Super Admin.** OpenAI and Meta
  secrets are hidden by default and AES-256-GCM sealed using the single
  server variable `SETTINGS_ENCRYPTION_KEY`. A read returns
  `{ set, last4, masked }`. `POST /settings/whatsapp/reveal` re-checks the
  current password, sets `Cache-Control: no-store`, and audits the field
  name. The account's wrong-password throttle applies. Saving settings,
  sending a link code and unlinking also re-check the current password.
  The bot acts as the active Super Admin who entered the code sent to
  each of their own phones. Up to five verified phones can be live, each named.
- **The assistant switch lives in `whatsapp_settings`**, on Settings ›
  WhatsApp & AI, and defaults to off. Only the Super Admin can change it.
  Turning it on requires the current password. Turning it off is immediate
  and requires only the session.
- **Every message passes the gates in `WhatsappService` first**: configured,
  "WhatsApp assistant" on, from one of the Super Admin's verified phones,
  not already handled (Meta redelivers;
  `RedisService.claimOnce`), at most ten minutes old (a queued "approve it"
  must not run after an outage), and the account still an active
  SUPER_ADMIN, re-read per message. A message failing any gate gets **no
  reply** — an answer confirms to a stranger that the number is a bot.
- **Every reply goes to the number the message came from**, the Super Admin
  phone that passed the gates. Neither the model nor a tool chooses a recipient.
- **The sender logs Meta's HTTP status and error codes.** Never log the text,
  the access token or Meta's error message, which can echo what was sent.
- **It acts as that user, through the owning services**, with their own
  permission set (`resolveAccess`, as `JwtStrategy`), so every permission,
  reach, check and audit row applies exactly as in the web app. Never a
  raw Prisma write from the bot.
- **The route answers Meta at once** and handles messages after; it reads
  the payload leniently and never 400s — Meta retries, then disables a
  webhook that refuses it. Message text is never logged.
- **Every tool with a module permission re-checks it with `canDo` before calling
  a service.** The webhook has no `AccessGuard`; the dispatcher is that
  boundary. An open picker read still needs the screen's VIEW in the bot.
- **The bot reads "today" in the asker's zone**, using the company's when
  their own is unset. `set_my_timezone` is the only `'own-account'` tool and
  updates the caller's own time zone through `AuthService.updateProfile`.
- **Tools return an explicit field allowlist, never a spread service row.**
  Only the fields needed to answer the question go to OpenAI.
- **The owning service renders each document.** The tool attaches it through
  the agent's context and `WhatsappService` sends it to the phone that passed
  the gates. The PDF bytes never reach OpenAI and the filename never reaches
  a server log.
- **A desk action is proposed first.** The tool stores its frozen payload
  and summary in Redis. CONFIRM is handled before the model and takes the
  action once, within five minutes, for the user it was proposed to. Check
  their current permission again and let the owning service enforce its rules.
- **A note written by the bot is always INTERNAL.** Marking a quote sent
  emails nobody, and the confirmation summary says so.
- **Anything other than CONFIRM cancels the pending action.** Drop it before
  answering the next message, even when that message proposes a new action.
- **History is the audit log.** Each answered question, proposed, confirmed
  or cancelled action, and sent document records the phone's label and last
  four digits at the time. Keep the message, reply, secrets and full number
  out of the event. A proposal ID links its events. Redis expires pending
  actions after five minutes and expiry writes no event.
- **Memory holds only user text and final replies** — at most six exchanges,
  expiring 30 minutes after the last write. Tool calls and results never
  survive the question; every OpenAI request uses `store: false`.
- **The model answers only from tool results**, never an estimated figure
  or an earlier reply treated as current CRM data. A missing fact is not on
  file; a failed tool is not an empty result.

**Ask AI runs on the same engine** (B15b, reviewed 4 Dec 2026).
`modules/ai/` owns the provider adapter, bounded loop and namespaced memory;
WhatsApp keeps its phone gates, proposals, documents and confirmations. Ask AI
uses the asking staff member's own access and reach, read tools only (explicit
`read: true`, no proposals, documents or own-account writes), plus `how_to`.
Every tool and data rule above applies unchanged. New finance read tools use
their owning services and explicit fields; dollar amounts go through cents
before `formatDollars`. Own commission rates default to the caller's id.

`whatsapp_settings.askAiEnabled` is independent of the WhatsApp switch and off
by default. Only Super Admin changes it: password and configured OpenAI key
to enable, session only to disable. Staff status reveals only enabled; off or
missing key gives 409 on ask. Accountant and referral-agent logins cannot use
any assistant route. Ask/reset act on the caller's own conversation, requiring
no module action; ask has a per-user 20/minute cost guard.

Memory is `ask-ai:memory:<userId>`: at most six user/final-answer exchanges,
30-minute TTL, no tool calls/results; reset/new and the reset route clear it.
Every answer audits tool names and outcome only, never question/answer text;
reset audits likewise. `store: false` remains mandatory. Page context is a
catalogue label, never arbitrary instructions, record ids or fetched records.
The keyword engine is deleted. The header is hidden while off; answers use
escaped text with limited Markdown and permission-gated reference links.
Web actions and document delivery wait on a separate decision.

## A timeline is two sources merged, and the merge is a pure function

The client asked for a notes timeline; half of it was already in `audit_logs`.
Status changes, reassignments and archives are the entries nobody has to
remember to type, so a timeline of hand-written notes alone is half a timeline.
`GET /notes/timeline` reads both and interleaves them.

**Page it by taking `skip + take` from each source and merging** — not by a
hand-written UNION. That is exact rather than approximate: the nth newest row
overall cannot be older than the nth newest row of either source, so the window
is always covered. It over-fetches on deep pages, which a timeline does not
have, and it keeps the row-level `where` clause readable at its call site,
which a raw query does not.

Two details are load-bearing:

- **The tie-break is the id, in the merge *and* in both queries.** Two rows
  written in the same millisecond — a status change and the note explaining it
  — are otherwise free to swap places between pages, which shows one entry
  twice and silently hides another. Both queries order by
  `[{ createdAt: 'desc' }, { id: 'desc' }]` and `newestFirst` settles the tie
  the same way.
- **The merge lives in `notes.timeline.ts` as pure functions with tests.** The
  failure here is an off-by-one across a page boundary, and a merge only ever
  exercised by opening a screen with four entries on it is a merge nobody has
  tested.

And **archived notes stay off the timeline.** Withdrawing a note is what taking
it off the record means; replaying it beside the events it was withdrawn from
says the opposite. The withdrawn half is the list endpoint with
`?archived=true`.

**An endpoint must not accept a parameter it ignores**, and dropping the field
from the schema is not enough to achieve that. `queryTimelineSchema` extends
`paginationSchema`, which carries `search`, `sortBy` and `sortOrder` — none of
which a chronological timeline honours. Omitting them made Zod *strip* the keys
rather than complain, so `?search=Citation` still answered 200 with the whole
timeline: the caller filtered nothing and was told it worked.

So that one query DTO is `.strict()`, and it is the only one that needs to be:
its sibling `GET /notes?search=` does filter, and a parameter that works on one
route and is silently dropped by its neighbour is exactly the confusion worth
spending a 400 on. **Before omitting an inherited pagination field from any
query DTO, decide what an unknown key should do** — silently ignored is a
wrong answer, not a lenient one.

## Only the author edits a note

Deliberately narrower than every other update in this system, administrators
included. The timeline renders a note under the name of whoever wrote it, so an
edit anybody else can make is a statement they did not write attributed to
them. An administrator who disagrees **withdraws it and writes their own**,
which leaves both on the record.

Withdrawing is wider — the author *or* an administrator — for exactly that
reason: taking a note off a record is moderation and does not put words in
anyone's mouth, and the note stays readable under Withdrawn with the trail of
who removed it.

This is also the one place a failed write answers **403 rather than 404**: the
caller has already read the note, so the information a 404 would protect has
been given.

**An archived subject is read-only, and that is a separate check from the
note's own state.** The same split `findOne` and `findLive` make everywhere
else: an archived client's timeline must still open — the Archived tab links
straight to it, and the entries explaining why it was archived are the ones
somebody came to read — but *writing* on a closed record adds commentary
nobody is working, on something absent from every live list. So `create` and
`update` refuse it with a **400** naming the reason (the caller can see the
subject, so hiding it would contradict the read they just did), while withdraw
and restore stay allowed: moderating an existing entry is not a new statement,
and taking something off a closed record is when it is most needed.

This is why `ClientsService.subjectRef` returns `archived` rather than just
resolving. A resolver that only answers "may you see it" cannot express
"you may see it and may not write on it", and the notes module had no way to
ask.

## A note's audience is a flag, decided once

`Note.visibility` is INTERNAL or SHARED, defaulting to INTERNAL — the same
direction upload visibility defaults to PRIVATE, and for the same reason.
Failing closed costs somebody a minute asking why an agent cannot see an
update; failing open puts desk commentary in front of the person who referred
the client.

**It is the referral portal's *Agent Update* field, built with the notes rather
than after them.** "A separate Agent Update field that brokers can
intentionally share with the referral agent" is a note with a flag on it, and
discovering that after building both is how two note systems end up in one
codebase.

**Since 27 Sep 2026 it filters the REFERRAL_AGENT role**, which is exactly the
rule this section promised before the role existed, and nothing else changed.
In `notes.service.ts`, for a partner: `findAll` forces `visibility: SHARED` and
live notes only, the timeline carries no audit events and SHARED notes only,
`load` answers 404 for anything else, and `assertMayWrite` refuses every write.
The only subject an agent reaches is `REFERRAL`, resolved through
`ReferralsService.subjectRef`, which scopes to their own referrals.

## The referral agent is a partner, not staff

`REFERRAL_AGENT` (`isPartner(role)` in `roles.ts`) can hold **nothing but
its own referrals, commissions and reimbursements** (`access.roles.ts`:
Referrals VIEW / CREATE, Commissions VIEW, Reimbursements VIEW / CREATE,
all at OWN — five actions). Four rules hang off that, and each
closes a leak that permissions alone would not:

- **The staff directory is desk data** — `GET /users` and `/users/:id` are
  open to every staff member and refused to the agent by `@StaffOnly()`
  (10 Nov 2026; it was the old matrix's `VIEW_TEAM`), and `/users/stats` and
  `/users/roles` need `USERS · VIEW`, which the agent can never hold.
- **A partner's upload is forced `PRIVATE` with no owner**, and a partner's
  `GET /uploads` lists only their own files. `isPartner` reads the stored
  role, so this holds whatever a permission set says. An agent must never be able to
  publish into the photo library or file something into a broker's folder.
- **Referral attachments are streamed through the referral, not the upload.**
  `GET /referrals/:id/attachments/:uploadId` resolves the referral in scope
  first, checks the upload URL is on it, then calls
  `UploadsService.openVouched()` — the **sanctioned bypass of `mayRead`**,
  because the desk broker is neither the uploader nor the owner of a file the
  agent uploaded privately. Any other caller of `openVouched` must vouch for
  the file through a record the same way; never call it with a bare id. The
  second caller is the Document Vault (`GET /documents/:id/file`), and it
  closes the matching hole on the way in: a document may only be filed on a
  file its filer could already read, or the vouched read would publish
  someone else's private upload to everyone who can see the folder. The
  third caller is an expense receipt (`GET /trip-expenses/:id/receipt`,
  B13), with the same rule on the way in: a receipt is stored only if its
  attacher could already read the file — checked when the receipt changes,
  never on an edit that re-sends the stored one.
  The fourth caller is a reimbursement receipt (`GET
  /reimbursements/:id/receipt`, B15a): it resolves the scoped claim first;
  filing requires the agent's own live PDF/JPG/PNG, checked by UploadsService.
  Changing a related referral is checked through ReferralsService; unchanged
  filed ids are retained on edit-form resends.
- **A partner response never carries desk data.** `partnerView()` in the
  referrals and commissions services strips notes, the broker and every price
  input. The agent sees their commission, never the profit it was derived
  from — `serialise` in commissions never returns the trip's pricing at all.

A commission structure (`commissionBasis` / `commissionPercentage` /
`commissionAmount`) lives on the **user row, for agents only** — the Users
service accepts it only on a `REFERRAL_AGENT` and clears it when the role
changes away. A commission copies it at creation; editing the agent's standard
later never rewrites a commission already raised.

**The agent's screens live at `/portal`, never under `/dashboard`.** Each role
has one area — `homeFor` / `belongsIn` / `landingFor` in `src/lib/roles.js` —
and three places keep people in theirs: sign-in lands on `landingFor(role,
?next)`, `proxy.js` protects both areas alike, and `AreaGate` in each layout
redirects a misplaced session once `/auth/me` answers. None of them is the
boundary (the API is); they stop an agent landing on panels that all answer
403. The portal reuses the CRM's shell through optional props (`AppSidebar` /
`NavMain` `home` + `sections`, `TopNav` `titleFor` + `showNotifications`) —
add a portal screen by adding an entry to `components/portal/portalNav.js`,
not a second sidebar.

## A document is visible exactly when its owner is

A vault document (#22) belongs to exactly one client, trip or operator, and
its row scope is **that owner's**, read through the owning module
(`ClientsService.visibleWhere`, `TripsService.visibleWhere`) — never a copy
of either `where`. Three rules on top:

- **Passports and IDs are their own permission,** `VIEW_SENSITIVE_DOCUMENTS`
  (scope §11). Without it they are absent from lists and a 404 when named —
  and a relabel out of PASSPORT/ID needs the same right, or a category change
  would publish one.
- **The audit row is written on the owner** (`document.added` on the
  Client, Trip or Operator), so filing reads on that record's timeline. Its
  metadata carries the category always and the title only for an
  unrestricted document: a passport's title can hold its number.
- **A document stores its upload by foreign key,** not the file's name, size
  or type — those are the upload's facts. A record's own list of upload URLs
  (`trips.documentUrls` was one) is a second document store; file into the
  vault instead.

## A balance is summed, never stored — and money is counted in cents

A credit applied to a trip is not a payment. It lowers the trip's amount due
and, when `beforeFet` (default), its taxable base, in `priceQuote`; profit is
unchanged (Ari Q3, 3 Dec 2026; Anthony to confirm).

`ClientCredit` is a ledger of movements (`CREDIT` / `APPLICATION`) and there is
**no `balance` column anywhere**. The balance is a sum over the rows, computed
on every read, exactly as a quote's total is: a stored figure beside the parts
it is computed from contradicts them the first time one is edited, and nothing
on screen says which half is right.

That is also why the client's request was not built literally. He asked for one
editable number — but the same sentence said "or select if it was used towards
another trip", and those two together are credits and applications. **He gets
the edit he asked for, on a row**, plus a trail he did not know to ask for.

Three rules that generalise to every money feature after this one:

- **The direction is a column, never a minus sign.** `amount` is always
  positive and `type` says which way it moves. A signed column invites `-5000`
  typed into a CREDIT, which reads as a credit and behaves as an application,
  and nothing on screen tells the two apart.
- **Arithmetic happens in integer cents**, in
  `client-credits.balance.ts`, as pure functions with tests. `0.1 + 0.2` is
  `0.30000000000000004` and a ledger is nothing but repeated addition. Convert
  by **parsing the decimal string, not by multiplying**: `1.005 * 100` is
  `100.49999999999999`, so the precision is gone before `Math.round` ever sees
  it and the ledger ends a cent light on a value the API had already accepted.
- **A money DTO refuses a third decimal place** (`money()` in
  `common/dto/numbers.ts`). The column is `Decimal(12, 2)`, so a third decimal
  is not a finer amount — it is one Postgres rounds on the way in, leaving the
  balance the service checked disagreeing with the row it wrote.

**A guard on a balance must be re-applied on restore.** An application cannot
take an account below zero, and that check lives on create, on update *and* on
restore: a $12,000 application withdrawn in March and restored in June lands on
whatever the account holds now, so without it a withdraw-and-restore walks
straight around the rule. On update it is measured against the ledger
*excluding the row being edited*, or raising an application by a pound is
checked against a balance that still contains its old value.

**`occurredAt` is not `createdAt`.** A trip cancelled on the 3rd and entered on
the 9th is a credit dated the 3rd; the audit column still records the typing.
The ledger sorts by the movement, which is why `sortableBy` is given an
explicit fallback here rather than the usual `createdAt`.

## A computed state is filtered by computing it, never by storing it

Receivables' "Overdue" and "Partially Paid" are worked out from the payments
and today's date, so no column holds them — and a stored copy would be wrong
from midnight until a job ran. Filtering on one is still exact: narrow by the
stored columns first, work each candidate's state out with **the same pure
function every read uses**, and filter the page query by the matching ids
(`stateWhere` in `receivables.service.ts`). Never page first and filter the
page afterwards — that shows short pages and a total that counts rows the
filter removed.

A module whose rows hang off a trip inherits the trip's scope through
`TripsService.visibleWhere(user)`, never a copy of the trip `where` clause.

**A bill with a payment ledger is built from the shared settling pieces** —
`common/money/settlement.ts` (paid, balance, due / partly paid / paid /
overdue, the overpayment check), `common/database/document-number.ts`
("INV-2026-0042"), `common/dto/payments.ts`, and on the screen `PaymentForm`,
`PaymentLedger` and `toPaymentRow`. Receivables and Operator Payments both
use them; a third money module adds only what is its own.

An invoice may have no trip (Ari Q5): scoped by its client, needs a description,
may charge FET at the rate copied from Settings on creation; it is not trip
revenue. The billed FET is a document snapshot, kept in step by
`receivables.amounts.ts` when amount or the FET tick changes.

**Receivables is labelled "Invoices"** (Feedback B6, 29 Nov 2026): the
sidebar, page and route (`/dashboard/invoices`; `proxy.js` redirects
`/dashboard/receivables…` keeping the query). The permission module stays
`RECEIVABLES` and the API stays `/receivables` — renaming either would
rewrite every stored permission set and break every saved client.

**Due dates on the Schedule** (`GET /schedule/due-dates`) read each kind
through its owner (`ReceivablesService.dueDates`,
`OperatorPaymentsService.dueDates`) and never read a kind the caller lacks
VIEW on. The bounded window (92 days, 500 rows) is the page.

**Which date a money figure counts by is fixed, and every report uses it.**
Revenue, profit, margin and trip counts go by the day a trip **departs**;
cash and FET collected by the day a **payment** arrived; outstanding AR/AP
as of today (decided 4 Oct 2026, `reports/reports.window.ts`). A figure
counted by booking date is sales activity, not revenue — name it so. And
trip money is summed by **`tallyTrips` in `trips/trips.figures.ts`** and
nowhere else: the Dashboard and Reports both call it, which is why they
cannot disagree about the same trips.

**Every file export goes through `common/export/tabular.ts`** — CSV or
XLSX from a module's columns and rows. It leaves an unknown figure blank,
keeps money as numbers in Excel, and prefixes text a spreadsheet would run
as a formula (`=`, `+`, `-`, `@`) with an apostrophe. A second writer would
be the copy that forgets that last part.

**A view over several modules reads each through its owner.** Transactions
stores nothing: each owner builds its rows in the shared `Movement` shape
(`common/money/movements.ts`) under its own scope, and the ledger merges pages
with `common/database/merge-pages.ts` — the same exact merge the notes
timeline uses. A kind the caller may not see is never read, rather than read
and hidden.

## An email's record says what actually happened to it

There is **one way to email somebody from the CRM**: `POST /emails`, reached
through **one form**, `components/common/email/ComposeEmailDialog.jsx`. A
screen that needs to email passes the records it is about as `context` and
never builds its own dialog, its own preview or its own merge.

- **Merge fields have one catalogue** (`email-templates/email.fields.ts`,
  served at `GET /email-templates/fields`). Each field is filled from the
  record it names, read through the module that owns it, in the sender's
  scope and with that record's own read permission — so a preview can never
  put a figure in an email its sender could not have opened. A field that
  cannot be filled **stays as its token and is named**; it is never blanked
  and never guessed, and nothing is sent while one remains.
- **Every email goes out through the mail queue, never inside a request**
  (6 Oct 2026). `MailService` adds a job to the BullMQ queue `mail`
  (`core/mail/mail.queue.ts`, on the app's Redis) and returns; the worker in
  `mail.processor.ts` sends it, retrying five times with backoff and stopping
  at once on a 5xx refusal. An invitation, a reset code or a composed email
  answers in milliseconds. Never call the mail driver from a request handler.
- A composed email is written as **QUEUED** first; the worker moves it to
  SENT, LOGGED or FAILED and only then writes the `email.sent` /
  `email.failed` timeline entries. The response carries `willDeliver` (a
  mail server is configured). A document the email is about is marked sent
  **by the server, in the send** (`markSent`, below) — never by the screen
  after it, and never when the email will only be LOGGED.
- **`SENT` means a mail server accepted it.** Without one configured the
  email is recorded as `LOGGED` — printed to the server log, delivered to
  nobody — and every screen and toast says "not delivered". A refusal is
  `FAILED`, answered with a 502, and still recorded. Never report a send the
  mail server did not take.
- **Marking a record sent is a separate act from emailing it.** A quote's
  or an itinerary's "Mark as Sent" delivers nothing and says so.
- **An email marks its document sent through `markSent`, and a final
  failure takes it back** (Feedback B6, 29 Nov 2026). `POST /emails` with
  `markSent: true` marks one document — the quote, else the invoice (DRAFT
  only), else the itinerary named by `itineraryId` — through **its owner's
  own rule** (`markForEmail`), only when `willDeliver`, and stores the state
  before in `email_messages.markedSent` before queueing. The right to mark
  (QUOTES · SEND, ITINERARIES · SEND, RECEIVABLES · CREATE) is checked
  before anything is resolved: 403. A screen passes `markSent` only when the
  person holds it, so an email they may send is never refused for a mark
  they may not make. If the owner refuses the mark, nothing is queued.
  When the worker finally fails the email, the owner's `undoEmailSent`
  restores the before-state **only while the document is exactly as the
  email left it** (same stamps; for an invoice, no payment recorded) —
  a later edit, decision or payment is never overwritten — and writes
  `<kind>.send_undone`. The enquiry and client stage a quote send moved are
  not rolled back. **Every final failure notifies the sender** (an
  `EMAIL_FAILED` notification, in the bell and by email, linking to the
  email in the sent log), saying what happened to the document. It was a
  task in B6; `TaskSystemKind.EMAIL_FAILED` stays in the enum for the tasks
  already written and nothing writes it now.
- **Core mail never imports a business module.** The worker reports a final
  failure through `MailOutcomes` (`core/mail/mail.outcomes.ts`), after the
  row is FAILED; a module registers a handler (`EmailsService`). A handler
  error is logged, never rethrown.
- **Ask an Operator records the ask, then opens the compose form**
  (`OPERATOR_REQUEST` template). `tripRequestId` / `operatorQuoteId` fill the
  request's facts for an operator only; luggage fields (`luggage_count`,
  `luggage_weight_lb`) are operator data and stay missing for a client. A
  starter template a flow opens with ships in a migration, not only in the
  seed, which never runs outside development.
- **A notification is how the system tells a person something happened**
  (Feedback B7, 29 Nov 2026). One service, `NotificationsService.notify(
  recipientIds, notice)`: a row in each active recipient's bell
  (`notifications`) and the same notice by email (`MailService.
  sendNotification`, the B5 shell, through the queue). A module that needs
  to tell someone calls it — never its own task, email or popover. It never
  throws: a notice must not fail what caused it. `noEmailFor` gives the bell
  without a second email to someone just emailed about the same event (an
  approver who got "approval required" is not also sent "trip booked").
  A new kind is a `NotificationKind` value and a `notify()` call.
  - Reminders run every five minutes from `modules/reminders/` (BullMQ, one scheduler, concurrency 1); each carries a `dedupeKey` so it is sent once; nothing older than 24 hours is caught up; overdue repeats weekly. FET is the tax-deadline exception: one digest per stage per company day, overdue every day while unsent, excluded when exempt or reported; `fetReminders` controls it.
  - **Who is told is decided where the event happens.** Every booking
    (`create` and `bookFromQuote`) tells every active Admin and Super Admin
    except the booker — the stored role, as Ari asked (R2-T5); approval
    tasks stay for those who may approve. A failed email tells its sender.
  - Transfer requests (`TRIP_TRANSFER_REQUESTED`) tell active TRIPS · ASSIGN
    holders except the requester. Decisions (`TRIP_TRANSFER_DECIDED`) tell
    the requester on approval, decline or system cancellation, with the
    decision note, and the previous broker when the trip moves. The receiver
    gets the existing TRIP_ASSIGNED notice/task. Actor notices are suppressed;
    requests/decisions create no tasks.
  - **The bell and `/notifications` are your own rows only**, with no
    permission decorator, like `/auth/*`; someone else's notice is a 404.
    The bell is not optional. Whether the *email* copy is optional — per
    person or one company switch — waits on Ari (Q15); add it then, as a
    setting read by `notify()`, never a second switch.
  - Reimbursement submission and information resubmission tell active APPROVE
    holders (`REIMBURSEMENT_SUBMITTED`); decisions and payment undo tell the
    owning agent (`REIMBURSEMENT_DECIDED`), and payment tells the agent
    (`REIMBURSEMENT_PAID`). The portal bell opens portal links and hides the
    desk's “View all” link; it never loads staff tasks without TASKS · VIEW.
  - **A notification is not soft-deletable**: nothing removes one; reading
    it is the only act. It carries the four audit columns (`createdBy` is
    who caused it, null for the system; `updatedBy` is the reader).
  - **The bell keeps "Tasks due"** as its second tab; its badge counts
    unread notices plus tasks due.
- **Every email is built in one shell, `core/mail/mail.layout.ts`.** Account
  emails call `renderEmail` (eyebrow, heading, code or button, notice);
  a composed message is wrapped by `renderMessage` inside `MailService.deliver`.
  Both always send a plain-text part too. No email builds its own HTML, and
  every value from a person is escaped there. The brand is a text wordmark
  until the logo setting exists; then pass `logoUrl` — an absolute,
  publicly reachable URL, because an inbox cannot send our session cookie.
- **A Postman run never emails a real person.** `26 · Email Templates`
  writes a probe client on `example.com`, which never delivers, and emails
  only that. **Every seeded account and contact is on `example.com`** (or a
  `*.example.com` subdomain for operators) since 7 Oct 2026 — the seed used
  `@tribecajets.com` and real operators' domains, which a configured mail
  server would have reached.

## Read every generated migration before it ships

`prisma migrate diff` renamed nothing: asked to turn `CommissionPaymentMethod`
into the shared `PaymentMethod`, it **dropped `commissions.method` and added it
back empty** — every paid commission would have lost its method on deploy.
`20260928100000_add_receivables` does it with `ALTER TYPE ... RENAME TO`
instead. A rename of a column, a table or an enum is always hand-written, and
any `DROP COLUMN` in generated SQL is read as a question, not an instruction.

Declare each partial index in the Prisma schema with the `partialIndexes`
preview feature. The migration SQL uses the same predicate and index name
Prisma would generate, so a later migration keeps it.

**Never `upsert` a model that has a partial unique index.** Prisma's native
upsert wrote `ON CONFLICT ("phone")` for `whatsappPhone.upsert({ where:
{ userId_phone } })`, aiming at the partial `phone` index rather than the
`(userId, phone)` key it was given, and Postgres refuses that (42P10, P2039
"Database error"). Every new WhatsApp phone link failed in production
(21 Nov 2026) while the mocked unit tests passed. Read the row, then
`update` or `create`, inside the transaction that already guards the race.
`WhatsappPhone` and `OperatorQuote` carry partial indexes today.

## Service layer rules

- Soft delete (`deletedAt`), never a hard `delete`. Every query filters `deletedAt: null`.
- Write an `AuditLog` row for anything that mutates state a person would ask about later — role changes, status changes, deletions, invitations.
- Never return `passwordHash`, `twoFactorSecret`, or raw tokens. Select explicitly; do not spread a Prisma row into a response.
- Cross-module reads go through the owning module's service, not a raw Prisma call into another module's tables.

## List endpoints

Every list endpoint is assembled from the shared pieces below. If you are about
to write paging, sorting or searching by hand, one of these already exists —
and the second hand-written copy is how the two modules silently drifted apart
the first time.

| Need | Use | Lives in |
|---|---|---|
| page / limit / search / sortOrder | `paginationSchema.extend({ ...filters })` | `common/dto/pagination.dto.ts` |
| sortable-column allowlist | `sortableBy(FIELDS)` in the **DTO** | same |
| skip / take | `toPrismaPagination(query)` | same |
| `{ success, data, meta }` | `paginate(items, total, page, limit)` | `common/types/api.types.ts` |
| `?search=` across columns | `searchAcross(query.search, [...])` | `common/database/filters.ts` |
| optional equality filters | `equalsAny(query, [...])` | same |
| `orderBy` | `orderByField(query.sortBy, query.sortOrder)` | same |

- **`DEFAULT_PAGE_SIZE` is 10 and `MAX_PAGE_SIZE` is 100**, both in
  `pagination.dto.ts`. The default is paired with the frontend's
  `DEFAULT_PAGE_SIZE`, and the ceiling with its `PAGE_SIZE_OPTIONS` — change
  one and you must change the other, or a link built in the UI stops matching
  what the API serves.
- **Lists open newest-first.** `sortableBy()` defaults to `createdAt` and
  `paginationSchema` to `sortOrder: 'desc'`, and that pairing is the default for
  every table. A row someone just created must be the first thing they see —
  an alphabetical or by-code default buries it wherever the alphabet puts it,
  which reads as "my save did not work". Override only with a stated reason.
- **Bulk actions reuse `bulkIdsSchema` and `bulkResult`**
  (`common/dto/bulk.dto.ts`). Every table has a checkbox column, so every module
  gets a `POST /<resource>/bulk-delete`. Three rules hold across all of them:
  **POST, not DELETE** (request bodies on DELETE are dropped by proxies, and a
  dropped body removes nothing while answering 200); **partial success is
  success** (ids that match nothing come back in `skipped`, because two people
  clearing the same rows both deserve to succeed); and **read the rows before
  updating them**, so the audit entry can name what was removed.
- **Sortable columns are allowlisted in the DTO, not the service.** Rejecting
  an unknown column at the edge with a 400 beats silently falling back to
  `createdAt`: the fallback hides a broken client, and it leaves the service
  re-checking something validation should already guarantee.
- Filters are explicit enum-typed query params, never a free-form `filter`
  object.
- The `where` clause is the security boundary, so it stays readable at the call
  site. Use the helpers for the repetitive parts; do not hide row-level scoping
  behind a query builder.
- **`searchAcross` matches the whole phrase or every word across its fields.**
  Multiword matching expands inputs of up to six words.
- **Never spread two `OR`s into one `where`.** The second silently replaces
  the first. Quotes spread its visibility (`OR` own / unassigned) and its
  search (`OR` client / operator / aircraft) side by side, so a broker
  limited to their own quotes saw every quote as soon as they typed a search
  (found 19 Nov 2026), and Trip Requests did the same (found the same
  day). Join them: `AND: [this.visibilityScope(user),
  this.searchWhere(query.search)]` — `quotes.scope.spec.ts` and
  `trip-requests.scope.spec.ts` pin it. A `where` that already spreads an
  `AND` folds its members into the one `AND` — a second spread `AND`
  overwrites the first just the same.

## Errors

An error never echoes or logs the query string. Keep the API prefix in its `path`.

`AllExceptionsFilter` already translates Prisma `P2002` → 409, `P2025` → 404, `P2003` → 400. Throw Nest's HTTP exceptions; do not hand-format error bodies in a controller.

---

# Part three — Frontend (Next.js 16, JavaScript)

Everything in part one applies here too.

## Design system & component rules

This project uses shadcn/ui (the `base-nova` style, built on Base UI — `@base-ui/react`, not Radix) as its component layer, with every color/radius/shadow centralized as CSS variables in `src/app/globals.css`. Light theme only — there is no dark mode, no `.dark` class is ever applied.

- **Never hardcode a color, radius, or shadow.** Check `src/app/globals.css` (`:root` + `@theme inline`) first. If the value you need isn't there, add it as a token in `globals.css` and consume it via a Tailwind utility (`bg-success`, `text-purple`, `shadow-card`, `rounded-sm`, etc.) — never a raw hex/`rgba()`/`px` arbitrary value in a component. Tinted/translucent variants should use Tailwind's opacity modifier on an existing token (`bg-success/10`) rather than a new hardcoded rgba.
- **Check `src/components/ui/` (shadcn primitives) and `src/components/common/` (our reusable wrappers) before writing new markup.** If shadcn has the component (button, input, checkbox, avatar, badge, table, sidebar, dropdown-menu, tooltip, sheet, collapsible, etc.), use it — don't hand-roll a `<button>`/`<input>`/status pill from scratch.
- **Never import a `ui/*` primitive directly into a page or feature component.** Customize the primitive itself (its `cva` variants in `ui/button.jsx`, `ui/input.jsx`, etc.) so its *default* look already matches Figma, and/or wrap it in a `common/` component for anything with app-specific behavior (`CommonInput`, `CommonOTPInput`, `UserAvatar`, `StatusBadge`). Feature code imports from `common/` or the customized `ui/*`, never a raw unstyled primitive.
- **Base UI's `Select.Root` needs an `items` prop to resolve a picked value back into its label — passing `value`/`onValueChange` alone is not enough.** Without it, `Select.Value` falls back to rendering the raw stored value (the enum, the id) instead of the option's label, because it resolves labels from `items`, never by inspecting the rendered `SelectItem` children. This bit every `<Select>` in the app at once — both wrapper components (`PickerSelect.jsx`, `CommonSelect.jsx`) are the only two places `<Select>` is rendered directly, and both now pass `items={normalizedOptions}`. If you add a third direct `<Select>` render anywhere, give it `items` too, or it will silently display ids again.
- **A dropdown over a server list is `RecordPicker`** (`components/common/record-picker/`,
  owner's design, 8 Oct 2026) — airports, operators, aircraft, clients,
  brokers: search always visible, 10 a page by default with 10/25/50/100,
  page numbers, all answered by the server, so there is no cap. It knows no
  module: pass the module's own hooks (`useList`, and `useOne` to label a
  saved id), fixed `params` and a `getOption(record) → { value, label,
  description }`. Each module gets a thin wrapper (`AirportPicker` is the
  first) and forms use the wrapper. A plain `PickerSelect` / `CommonSelect`
  is for a fixed set of options (an enum), never for records — and never a
  `useX({ limit: 100 })` list feeding one, which silently drops record 101.
  Since 10 Nov 2026 every form and every table filter is on it (filters with
  `variant="filter"`); wrappers: Airport, Operator, Aircraft, Client, Broker,
  Assignee, ReferralAgent, Trip, TripRequest, EmailTemplate. `BrokerPicker`
  lists everyone who can own a record (`BROKER_ROLES`, via `?role=` with
  several roles); a `getOption` returning null leaves that row out.
- **Forms**: use `CommonInput` (`src/components/common/CommonInput.jsx`) for every text/email/password/textarea field — pass `type`. Password show/hide state lives inside `CommonInput`, not in the parent. Use `CommonOTPInput` for any digit-code input.
- **A secret field on a settings screen is `SecretField`.** It hides the
  stored value by default and holds a revealed value only while it is shown.
- **A button beside an input is `IconActionButton`** (`components/common/`,
  developer's rule, 20 Nov 2026): an icon, the input's own height (`h-10`),
  a tooltip that is also its accessible name, and a tone (neutral, primary,
  success, destructive) from the theme tokens. A text button beside an
  input stood taller than it and looked broken. The row is `flex flex-wrap
  items-end`, so the buttons stay beside the input and wrap only when
  narrow.
- **Icons**: prefer the Figma-exported SVGs under `public/dashboard/icons/` and `public/auth/icons/`. Only reach for `lucide-react` when Figma didn't export the icon you need (e.g. the password-hidden `EyeOff` state, or icons shadcn primitives require internally like sidebar/dropdown chevrons) — and when mixing is unavoidable for a matched pair (e.g. show/hide eye), use the same icon family for both states rather than mixing Figma + lucide within one control.
- **Images**: always `next/image`, never `<img>`, never the `unoptimized` prop. Local assets under `public/` need no remote-pattern config. Use `fill` + a sized `relative` parent for background/cover photos, explicit `width`/`height` for everything else.
- **An authenticated upload needs `next/image`'s `loader` prop, not the default.** `GET /uploads/:id` requires a session, and the default loader resolves a relative `src` with its own *server-side* fetch — one with no access to the browser's httpOnly cookie, so it 401s and the image never renders. Every image built from `uploadUrl()` needs `loader={passthroughImageLoader}` (`src/services/uploads.service.js`), which hands the URL straight to the browser instead — the same reasoning this app's download links already rely on a real browser request for. A static file under `public/` never needs this.
- **Every uploaded or gallery image is previewable, through one component.** Wrap it in `<ImagePreview>` (`src/components/common/image-preview/`) rather than a bare `<Image>` — hover shows an expand icon, click opens a full-screen zoom/pan lightbox, and passing the whole set an image belongs to (not just the one image) gets prev/next navigation for free. `FileUpload`'s upload bricks and `ItineraryPreview`'s aircraft gallery are the pattern to follow. This is the same "one reusable component, not one per screen" rule as everything else in this file — do not hand-roll a second hover-to-zoom treatment.
- **A photo field that feeds a document offers the photo library.** Pass `library` to `FileUpload` (and `suggested` when the form knows which photos are relevant, as the quote form does with the chosen aircraft's). The library is every `PUBLIC` image already on the server — client adjustment #3's "stock image database" — so the desk picks a photo again rather than uploading it twice. Never build a second picker.
- **Layouts, not wrappers**: if a visual shell wraps every page in a route group (the auth hero-split panel, the dashboard sidebar), it belongs in that group's `layout.js` — never re-imported and wrapped around each page's JSX by hand. `src/app/(auth)/layout.js` and `src/app/dashboard/layout.js` are the examples to follow.
- **Never `window.confirm` / `alert`.** A question goes in
  `components/common/ConfirmDialog.jsx`; a form that can lose work uses
  `useUnsavedChangesGuard` (links and Cancel ask in that dialog; only tab
  close and reload get the browser's prompt, which browsers insist on). A
  refusal about the rows a dialog lists shows inside it (`BulkDeleteDialog`'s
  `error`), not as a toast behind it.
- **Reuse, don't duplicate.** Before adding a new status-color map, badge variant, or avatar treatment, check `src/components/common/StatusBadge.jsx` / `UserAvatar.jsx` first — these exist specifically because 4+ components used to hand-roll their own copies.

## Never duplicate code — extract a reusable component

If you are about to paste, retype, or closely re-derive a block of JSX/markup that already exists elsewhere in the codebase (even with different text/props), stop and extract it into a reusable component instead. This applies at any scale — a whole page section, a form-field group, a title+description header block, a status badge, a card shell. `AuthCardHeader`, `StatusBadge`, `SearchInput`, `UserMenu`, and `FilterTabs` all exist because the same markup was found copy-pasted across 2+ files; that duplication should have been caught before it landed. Before writing new markup:

1. Grep for a similar-looking block elsewhere in `src/`.
2. If found (even once, if you're about to add a second usage), extract a component to `src/components/common/` (generic) or the relevant feature folder (`src/components/auth/`, `src/components/dashboard/`) before proceeding.
3. Never let the same visual/structural pattern exist in 3+ places as separate hand-rolled copies — that's a signal a reusable component is overdue.

## Responsiveness is mandatory, not optional

Every screen and every new component must work across mobile, tablet, and desktop widths — this is a hard requirement, not a nice-to-have. Concretely:

- Default to mobile-first Tailwind classes (unprefixed = smallest screens) and add `sm:`/`md:`/`lg:`/`xl:` overrides for larger viewports — never ship a fixed-width layout that only works at one breakpoint.
- Multi-column layouts (dashboard grids, the Financial Attention two-column panel) must stack to a single column below `lg` (`grid-cols-1 lg:grid-cols-2`), not overflow or squeeze.
- Fixed pixel widths (`w-[Npx]`) on anything that isn't a small fixed-size icon/badge are a red flag — check whether it should be `flex-1`/`w-full`/`min-w-0` with a `sm:`-gated fixed size instead (see `CommonOTPInput`'s `fixedWidth` variant for the pattern: fluid by default, fixed-width only from `sm:` up).
- Test/verify at minimum three widths before considering a screen done: ~375px (mobile), ~768px (tablet), ~1440px (desktop).
- The dashboard sidebar's built-in mobile behavior (shadcn `Sidebar` collapses to an off-canvas `Sheet` below `md`) is the reference pattern for "component that adapts by breakpoint automatically" — prefer primitives that already do this over hand-rolled `hidden md:block` toggles where possible.
- **Mobile-only sizing must reproduce the existing value verbatim at `sm:` and up.** When shrinking padding/gap/font/icon size for small screens, gate the smaller value unprefixed and repeat the *original* value at `sm:` (e.g. `gap-3 sm:gap-6` where `gap-6` was the prior constant) — never introduce an intermediate step (`gap-3 sm:gap-4 lg:gap-6`) or shift alignment/breakpoints that change how the design already looks at tablet/desktop. Verify by screenshotting ~768px and ~1440px, not just mobile, before calling a responsive change done.
- **Stat/metric tiles go 2-column on mobile, not 1-column.** `StatsGrid`/`StatCard` (dashboard), `SimpleStatsRow` (trips, operator sourcing, schedule), and `TripDetailsView`'s financial `StatBox` grid all use `grid-cols-2` as the base (unprefixed) class with tighter padding/icon/font sizes below `sm`, then match the original desktop values at `sm:`+. Follow this pattern for any new stat/KPI tile group instead of stacking to a single column.
- **Tables get a card view below `lg`, not horizontal scroll.** A data table wider than it is usable on mobile (search/filters + `overflow-x-auto` table) gets a companion per-row `*Card.jsx` component and a `*CardsContainer.jsx` that lists them, rendered `lg:hidden` beside the original `<Table>` wrapped in `hidden lg:block` — see `TripCard`/`TripsCardsContainer`/`UpcomingTripsContainer` and `SourcingRequestCard`/`OperatorSourcingCardsContainer`. The search/filter toolbar and `TablePagination` footer stay shared (rendered once, not duplicated per breakpoint); only the row-rendering body swaps. Row-action-menu items and navigation handlers are extracted into one function (e.g. `getRowActions(row)`) so the table rows and the cards call identical logic.
- **Dense grid views (calendar week/month) get a genuine mobile layout, not a scroll wrapper.** `ScheduleView`'s `WeekGrid`/`MonthGrid` render a compact mobile view `lg:hidden` (day-chip picker + single-day agenda for week; small tap-to-select day grid + agenda for month, both using `FlightEventCard`) beside the original dense grid wrapped `hidden lg:block`/`hidden lg:flex`. Reuse existing store state (e.g. `useScheduleStore`'s `currentDate`/`goToDate`) for the "selected day" instead of adding new local state.
- **TopNav is sticky** (`sticky top-0 z-30`) so it stays visible while the page scrolls; keep new overlay z-indexes below the shadcn popover/dialog/sheet default of `z-50`. Header controls (notification bell, profile menu) share the same explicit height per breakpoint (`h-9 sm:h-11` / `size-9 sm:size-11`) rather than relying on intrinsic content height, so they stay visually aligned.

## Animation convention

This project uses **Framer Motion** (`framer-motion`) for entrance/reveal animations — smooth, relaxing, premium-feeling, never abrupt or bouncy-by-default. Reusable primitives live in `src/components/common/`:

- `Reveal` — scroll-triggered fade+slide-up (`whileInView`, animates once). Use for dashboard sections/cards that appear as the user scrolls down a long page.
- `StaggerContainer` + `StaggerItem` — mount-triggered cascade (`initial`/`animate`), used for auth screens where the whole card is above the fold. Wrap the group in `StaggerContainer`, wrap each direct visual chunk (header, form, button) in `StaggerItem`. Pass `as={motion.form}` (imported from `framer-motion`, not a bare string) when the item needs to render as a real `<form>`.

Don't hand-roll a new `motion.div` with bespoke `initial`/`animate`/`variants` for a standard reveal — reuse `Reveal`/`StaggerContainer`/`StaggerItem` first. Only reach for a bespoke `motion.*` block (as `AuthCard`'s card-level scale-in and `SuccessCard`'s checkmark pop do) for a genuinely one-off entrance effect that the shared primitives don't cover.

Overlays (Popover/Dialog/Sheet content) get the same treatment: don't ship shadcn's default 100ms overlay transition — customize the primitive's own open/close animation classes (see `ui/popover.jsx`) to the project's slower, smoother duration/easing instead of overriding it per-callsite.

## Dummy data and state: never inline, always store-backed

This project has no backend yet, but components must be written as if the data source could be swapped for a real API tomorrow. Two rules, always applied together:

- **All placeholder content lives in `src/dummyData/`, one file per page/section/component it feeds** (`src/dummyData/trips.js`, `src/dummyData/schedule.js`, `src/dummyData/operatorSourcing.js`, etc.). A dummy-data file exports plain data (arrays/objects) and nothing else — no components, no JSX.
- **All state and the functions that mutate it live in `src/store/`, as Zustand stores, one store per page/section/component domain** (`src/store/useTripsStore.js`, `src/store/useScheduleStore.js`, ...), built with `zustand`'s `create()`. A store seeds its initial state from the matching `dummyData` file and exposes both the state and the actions that operate on it (filters, selection, pagination, sorting, etc.) as one hook.
- **Components never define dummy content inline and never hold this kind of state in local `useState`.** A page/section imports the store hook (`const { trips, statusFilter, setStatusFilter } = useTripsStore()`) and calls its actions — it does not construct arrays of fake rows, hardcode option lists, or manage filter/selection state itself. Local `useState` is still fine for things that are genuinely local and disposable (an input's uncontrolled draft value, a popover's open/closed flag) — the line is: if another component might need to read or react to it, or if it represents "the data," it belongs in a store, not `useState`.

Before adding a new table, list, or filterable view: create its `dummyData/*.js` file, create its `store/use*Store.js` file, then build the component against the store hook. Never take a shortcut and inline the array "just for now."

- **Always use optional chaining (`?.`) when referencing object properties, arrays, store states, and function callbacks** (e.g. `items?.map()`, `priorities?.length`, `stat?.label`, `onActionClick?.()`, `agent?.name`), ensuring runtime safety against undefined/null states when data is loading or empty.


---

## Data layer: once a module has an API, it is API-backed

The "Dummy data and state" section above describes how a screen is built **before** its backend exists. As each module's API lands, that module graduates and the rules below take over. Both states coexist — `trips` may still be dummy-backed while `users` is live.

When a module graduates:

- **Server data comes from React Query, never from a zustand store.** Delete the store's data array, its filter/pagination getters and its mutating actions. A store may keep genuinely client-only state (which dialog is open, which row is selected) — nothing that the server owns.
- **Its `dummyData/*.js` file goes away** with the store's dependency on it. Do not leave a stale copy "for reference".
- **Every leftover placeholder in its components goes with it.** The dummy file
  is the obvious half; the dangerous half is what stayed behind in the JSX —
  `value={x || "4.8"}`, a form defaulting a rating, a score derived from a
  string with `parseFloat`. Grep the module for `|| "` and for literal numbers
  after wiring it up, and delete what you find.
- **Missing data renders as missing.** Em dash, "Not rated", "Not on file" —
  never a plausible-looking stand-in. The mapper is the single place that turns
  null into "—", so components read the mapped value directly and add no
  fallback of their own. See the rule in the root `AGENTS.md` for what this
  cost us on operators.
- **A default parameter is a fallback.** `function Banner({ date = "Aug 12,
  2026" })` is the same bug as `value || "4.8"`, and it hides better: it looks
  like an ordinary signature rather than a placeholder. `ClientFollowUpBanner`
  defaulted its date, note and status that way; only the Overview tab passed
  real values, so the other four tabs showed an invented follow-up — about a
  Miami → New York round trip — for every client in the system, and switching
  tabs changed the client's follow-up date.
  **Pass the record, not pre-formatted pieces of it.** A component that takes
  `client` and reads what it needs cannot be called without the data; one that
  takes six strings can, and eventually is.
- Read the module's `src/hooks/<module>/README.md` if there is one; `src/hooks/auth/` is the reference implementation for everything below.

## Services and hooks

- One service per module: `src/services/<module>.service.js`, exporting plain functions that call the shared `request()` from `src/lib/axios.js`. A service does nothing but shape the request and return `data` — no toasts, no navigation, no cache access.
- One hook per operation, one file per hook, under `src/hooks/<module>/`, re-exported from that folder's `index.js`.
- **Query hooks return the query object itself. Mutation hooks return the mutation itself.** Never a hand-built `{ data, loading, error }` shape — the component destructures what it needs.
- **Timing never appears in a hook.** `staleTime`, `gcTime`, retry and refetch behaviour come from the presets in `src/config/query.config.js`, which read `NEXT_PUBLIC_QUERY_*` env vars. A raw number in a hook is a bug.
- Query keys come from `src/lib/queryKeys.js`. Never inline an array literal as a key.
- **A read-only view over one module files its keys under that module's
  namespace.** Schedule's keys start `["trips", "schedule", …]`, so every write
  that already invalidates `trips.all` — a trip, its itinerary, an invoice —
  refreshes the calendar too, and no hook has to know the calendar exists.

## Hooks own the side effects; components stay clean

**All of it lives in the hook** — success and error toasts, cache invalidation, redirects, session teardown. A component calls `mutate(values)` and renders state. If you find yourself writing `onSuccess` inside a component, the logic belongs in the hook instead.

Invalidation goes through the module-level query client (`src/lib/queryClient.js`) so any hook file can invalidate any other module's keys without prop-drilling a client.

## URL is the source of truth for table state

**Every tab, page, filter, sort and search term lives in the URL query string.** Not in a store, not in `useState`.

This is not cosmetic. A pasted or reloaded URL must reproduce exactly what the user was looking at — same tab, same page, same filters — and back/forward must step through those states.

Use the shared `useTableQueryParams` hook (`src/hooks/common/useTableQueryParams.js`); do not hand-roll `useSearchParams` juggling per table.

- **Defaults are omitted from the URL.** Page 1 with no filters is a bare `/dashboard/users`, not `?page=1&role=ALL`. Reading a missing param yields the default.
- **Changing any filter, search term or tab resets `page` to 1.** Landing on page 4 of a 1-page result set is a bug.
- **Filter/tab changes use `replace`, not `push`**, so back does not walk through every keystroke. Only a genuine navigation pushes.
- **Search input is debounced before it reaches the URL** (the field itself stays controlled and instant).
- URL values are **untrusted input**: validate and clamp every one before it reaches a request. A hand-edited `?page=-5&limit=99999` must degrade to the default, not 500 the API.
- The wire vocabulary is the backend's enum casing (`SENIOR_BROKER`), and that is what goes in the URL. Display labels are mapped at render time.

## Table state is assembled from shared builders, never hand-written

`useTableQueryParams` is the whole engine; a module's hook declares only what
is actually specific to it. Everything below already exists — writing a second
copy is the bug this section exists to prevent.

| Need | Use |
|---|---|
| page / limit / sortBy / sortOrder fields | `paginationFields(SORTABLE_COLUMNS)` |
| a debounced text search field | `searchField()` |
| a dropdown filter over a fixed set | `filterField(ALLOWED_VALUES)` |
| the object to send to the API | the hook's `queryParams` |
| `setPage`, `setRole`, `setStatus`, … | the hook's `setters` (generated from the schema) |
| moving pages, clamped | the hook's `goToPage(page, pageCount)` |
| the rows-per-page dropdown | `<PageSizeSelect value onChange />`, in the toolbar beside the filters |
| the bulk-remove button | `<BulkDeleteButton count itemLabel onClick />`, beside the table's primary action |
| the bulk-remove confirmation | `<BulkDeleteDialog items itemLabel onConfirm />` |
| the archived view | an `archived` field in the schema, surfaced as a tab |
| the restored marker | `<RestoredBadge at by />` |
| archive field labels | `toArchiveFields(record)` from `@/lib/archive` |
| page numbers with collapsed gaps | `<TablePagination onPageChange />`, windowed by `buildPageItems` |
| a filter over records (brokers, operators, aircraft…) | the module's picker with `variant="filter"`, `allowClear` and an "All …" `clearLabel` — `RecordPicker`, searched and paged by the server; id in the URL (10 Nov 2026 — `useIdFilter`, which built one from the first 100 rows, is deleted) |

- **Mark view-only fields `local: true`.** A tab id belongs in the URL but must
  never reach the API — it is not part of the query key, and including it
  refetches the table every time someone switches tabs.
- **`SORTABLE_COLUMNS` mirrors the API's allowlist exactly.** A value the API
  would reject with a 400 must not survive the URL either.
- **`DEFAULT_PAGE_SIZE` is 10 and `PAGE_SIZE_OPTIONS` ends at 100**, the API's
  hard cap. Both live in `hooks/common/useTableQueryParams.js` and are paired
  with `DEFAULT_PAGE_SIZE` / `MAX_PAGE_SIZE` on the backend.
- **Rows-per-page is a URL param like any other**, and changing it resets the
  page — page 4 of 10-per-page is not page 4 of 100-per-page. It belongs in the
  toolbar with the filters, not in the footer.
- **Tables open newest-first.** `paginationFields()` defaults to `createdAt`
  descending, matching the API. Do not override it per table without a reason.
- **A table with checkboxes gets bulk remove.** The button appears only when
  something is selected — never sitting there disabled — and the dialog
  **lists the rows by name**: "Delete 12 items?" asks someone to trust a count
  they cannot check, and a mis-click on select-all looks identical to a
  deliberate selection. Clear the selection after a successful removal, or the
  button keeps offering to remove rows that no longer exist.
- **Every module with soft delete gets an Archived tab.** It is the same list
  endpoint with `archived: true`, so it reuses the same table, filters and
  pager. The tab is derived from that one field rather than being separate
  state — two sources for "which half am I looking at" will disagree.
- **Users & Roles is the exception: no remove, no Archived tab.** A staff
  account is never deleted — suspending it is the way out, and that is a status
  change inside Edit. The module has no remove or restore hook, its service has
  no `remove`/`restore`, and `toTeamMember` carries no archive fields. Do not
  "restore consistency" by adding them back.
- **The Archived tab swaps columns and verbs.** It shows "Removed On" and
  "Removed By" in place of columns that mean nothing for a removed record, and
  its only row action is Restore — no Edit, no Remove, no Add button.
- **Whatever the checkbox column offers, both tabs offer.** If a table has
  selection it needs a bulk action on Archived too — Restore there, Remove on
  the live list. Checkboxes with no button is a selection that does nothing.
  Pass `action="restore"` to `BulkDeleteButton`/`BulkDeleteDialog` rather than
  writing a second button and a second dialog.
- **A detail view must open for an archived record.** The Archived tab links to
  it, so a detail endpoint that filters `deletedAt: null` lists a row and then
  404s it. Load it, say it is archived, and offer Restore instead of Edit and
  Remove.
- **A restored record keeps its badge for good.** It is a fact about the
  record, not a transient state; a table that stops saying it after thirty days
  quietly changed what it tells you.
- **There is no permanent delete.** Never add one, and never offer it in a
  menu.
- **A pager shows page numbers, not just the current page.** Pass
  `onPageChange` so they are jumps; `buildPageItems` (`src/lib/pagination.js`)
  decides which to render and where the ellipses fall. Never re-derive that
  windowing in a component.
- **`onPageChange` and the page-size control are opt-in, per module.** Tables
  that are still dummy-backed omit both and keep Prev/Next — that is correct,
  not an oversight. They get wired up when their own module is built. See
  "Fix a module when we reach it, not before" in the root `AGENTS.md`.
- A new filter should be one schema line and nothing else. If it needs a
  hand-written setter or a bespoke memo, extend the shared hook instead.

## Do not offer an action the caller's role cannot perform

`usePermissions()` (`src/hooks/common/usePermissions.js`) reads what the API
ships with `/auth/me`: `canAccess(Module.X, Action.Y)` and `reachOf(Module.X)`.
They decide whether to render a write control — Add, Edit, Remove, Restore,
bulk actions and the checkbox column that feeds them.

- **Hide, do not disable.** A greyed-out button invites a click and explains
  nothing. An assistant should see the record and the View action, not four
  controls that answer 403.
- **A checkbox column goes with its bulk action.** If the role cannot act on a
  selection, the column is not rendered at all — selection with no button is a
  control that does nothing, the same bug the Archived tab had.
- **Never re-derive permissions from `role`.** The server owns them and sends
  them; a second copy in JavaScript drifts silently the first time a default
  changes. `src/lib/access.js` holds the module and action *names* and nothing
  else.
- **This is never the security boundary.** It renders buttons. Every route
  re-checks the same set server-side, because anything sent to a browser can
  be edited in one.
- While the session is loading every answer is `false`, so a control appears a
  moment late rather than appearing and being taken away.

Every screen is wired this way. The old matrix's `canWrite` / `can` /
`scopeFor` were deleted on 10 Nov 2026 after the last 14 callers moved; a
button decided by anything else would disagree with its route for anyone whose
set differs from their role's defaults.

**A control narrower than editing is its own action, mirrored exactly.** A
broker may edit a client (`CLIENTS · EDIT`) but not hand it to another broker
(`CLIENTS · ASSIGN`, locked for brokers) — and the same for trips
(`TRIPS · ASSIGN`, 10 Nov 2026). The form tests the same action —
`canAccess(Module.CLIENTS, Action.ASSIGN)` — and leaves the broker picker out
entirely, *and omits the field from the payload*. Hiding the control but still
posting its value is how every broker edit came back 403.

## A control's value is the wire format; its label is for reading

`CommonDatePicker` emitted `"Aug 12, 2026"` — the string the Figma mock showed
— and every date field on the API rejects that with "Use a YYYY-MM-DD date".
Quotes, leads, aircraft maintenance and sourcing requests all pass the picker's
value straight to the server, so **none of their dates could be saved at all**,
in four modules, silently, until someone tried one.

This is the same rule the project already applies to enums, and it applies to
every control: **the value a component emits is what the API accepts**, and the
friendly version is produced at render time, for reading only. A control that
emits a display string has made every one of its call sites responsible for
translating it back, and they will not all remember.

**Times of day are `"HH:MM"`, 24-hour, on the wire** — `parseTime` /
formatting in `src/lib/time.js`. `TimePicker` used to emit `"08:00 AM"`, so a
client follow-up scheduled with a time was refused by the API and the dialog
closed as if it had saved. What a person reads is 24-hour too — see
"Every time is shown on a 24-hour clock" in part one.

**A calendar date (`@db.Date`) is rendered with `formatCalendarDate`**, which
formats in UTC, and loaded into an input with `toDateInput` (both in
`src/lib/date.js`). The API stores the 14th as midnight UTC; formatting it in
local time shows the 13th everywhere west of Greenwich. Timestamps keep using
the local-time formatters.

**An edit form seeds every calendar date through `toDateInput`, never the raw
API value.** `DatePicker` tolerates a full timestamp for display, so a form
that loads `2026-10-16T00:00:00.000Z` looks right and posts it back unchanged
— and the API refuses it with "Use a YYYY-MM-DD date". The quote edit form did
this: changing only the expiry failed on the untouched departure date (12 Oct
2026).

The same component also opened on a hardcoded month, offered a hardcoded
"Today", and matched the selected day by substring so the 1st highlighted the
10th. Shared controls get used everywhere; a mock value left in one is a wrong
answer on twenty screens.

## Sign-in is limited only by its failures (since 15 Oct 2026)

**The owner's rule:** a correct sign-in is never limited — not by how often,
not for any role. Only **failed sign-ins** and **emailed codes** are, and
the company sets how much in **Settings › Rate Limiting**
(`company_settings`, section `rateLimits`), every limit with a "Never".

It replaced `@RateLimit({ limit: 5, windowSeconds: 900 })` on `/auth/login`,
which counted *requests* per IP: the client, switching between the five
role accounts while testing, was refused the sixth sign-in with a correct
password, and an office behind one IP shared five sign-ins between
everyone. **Never put a request counter back on a sign-in or code route.**

- **`SignInThrottleService`** (`modules/auth/`) is the one implementation;
  the rules are pure functions in `sign-in-throttle.ts`. Redis-backed, and
  it reads the settings on every attempt, so a change applies at once.
- **A wrong password counts, and so does an email with no account** — the
  answers must never say which addresses exist. **A right password clears
  the count.** The failure that reaches the limit is the first 429.
- **A pause refuses every attempt, the right password too.** A pause that
  let the right password through would tell a guesser which one was right.
  Every 429 says how long to wait — the error filter drops `retryAfter`, so
  the wait is in the message, and the screens show the message.
- **Whose failures count together is a setting**: `ACCOUNT_AND_IP`
  (default — one person's typos never pause a colleague), `ACCOUNT`, `IP`.
- **Codes are counted per address** (two-factor resends and reset codes
  together); the code a correct sign-in sends is not. Wrong guesses per
  code are `codeAttemptLimit` — it replaced the `VERIFICATION_MAX_ATTEMPTS`
  env var, which was deleted so there is one number.
- **A WhatsApp link code is not counted** (developer's decision, 21 Nov
  2026). Sending one already re-checks the Super Admin's current password,
  and while a phone was being set up in Meta every refused send used up the
  limit, locking the number out for fifteen minutes. Wrong guesses at the
  code are still `codeAttemptLimit`.
- **A wrong current password on My Account** follows the same limit, counted
  per account and apart from sign-in.
- **"Never" (`null`) counts nothing and lifts a running pause** — it is the
  owner's switch, and the screen says in red what it gives up.
- The fixed per-route limits left — refresh, activity ping, public branding
  — stay `@RateLimit` with the env multiplier; they are not sign-ins.

## Signing out an idle session takes both sides

The browser owns the precise timer, because only it can tell whether a person
is there. Four things make that harder than a `setTimeout`, and all four are
requirements:

- **"Touched" means a person, not the network.** Only real input counts, or a
  dashboard polling in a forgotten tab keeps the session alive for ever.
  `mousemove` is not input — a trackpad nudged by a sleeve fires it.
- **A sleeping machine fires no timers.** Compare the clock against a stored
  timestamp on a short tick; never schedule one shot at the deadline, or a
  laptop closed for three hours wakes with minutes still "remaining".
- **Tabs share a session**, so the last-activity stamp goes in `localStorage`.
  Otherwise the idle tab signs out the tab someone is working in.
- **Warn before acting.** Signing out silently loses whatever was on screen.

**And the server has to refuse the refresh**, or the whole thing is a UI
convention that anyone can switch off in a browser. The signal is the
session's **`lastActiveAt`**, moved only by real activity: the browser sends
`POST /auth/activity` on real input — at most every two minutes, claimed
through a shared `localStorage` stamp so one tab pings for all — and at once
on "Stay signed in". The limit is the idle timeout plus five minutes of slack
for that throttle; a renewal copies `lastActiveAt` forward, because renewing
a token is not a person doing anything.

It used to be the refresh token's *age*, which only resets when a request
happens to find the access token expired. Someone reading, or typing a long
form without saving, kept the browser's timer alive ("Stay signed in" reset
only the browser) while the server's clock ran out, and the next reload
landed on sign-in (fixed 7 Oct 2026). **Any new "I'm still here" path must
reach the server.**

**The limit ships from `/auth/me`, never from the frontend's own env** — the
same reason the permission matrix does. Two copies of one number drift, and
they drift silently.

**The company can switch it off** (owner's decision, 12 Oct 2026):
Settings › Security & Session › "Automatic logout after inactivity",
`company_settings.idleLogoutEnabled`, on by default. It is a setting, not an
env var, and it is honoured on **both** sides or it would be a fake control:
off, `TokenService.idleLimitMs()` is null — refresh, the activity ping and
the sessions list drop the idle cut-off — and `/auth/me` → `session` carries
`idleLogoutEnabled: false`, so the browser runs no timer and no warning.
**Activity is still recorded while it is off** (the stamp and the ping), so
switching it back on measures idleness from real use rather than signing out
everyone who was working. The timeout and warning are kept while it is off,
greyed on the screen. Never add a second switch for this (an env var, a
frontend flag): one setting, read by the server and shipped to the browser.

## A session is one device, and only theft ends them all

Every sign-in is its own `RefreshToken` chain — one per browser — renewed
independently and carrying `sessionStartedAt` forward on each rotation. What
ends what is fixed (6 Oct 2026):

- **One device:** signing out, its idle timeout, its own expiry, and being
  revoked from the sessions list. **An idle refusal revokes only the row it
  refused.** It used to revoke every session the user had, so a phone left
  on a desk signed the owner out of the laptop they were working on.
- **Two tabs renewing at once is not theft.** They share one cookie jar, so
  the second arrives with the token the first just replaced. A token rotated
  within the last 30 seconds whose replacement is still live is answered
  with the session and no new cookies (`ROTATION_GRACE_MS`); outside that
  window a replay still ends every session.
- **Every device:** a reused refresh token (theft), a password reset, an
  administrator suspending the account (the per-request user check), and a
  signed-in password change — which keeps the device that made it.

`GET /auth/sessions` lists only sessions that could still refresh — not
revoked, not expired, not idle past the limit — because a closed browser
holds a token nobody revoked and must not read as signed in. There is **no
location column**: it would need a paid IP-lookup service. Two-factor carries
the sign-in's "Remember me" on the verification code (`rememberMe`), or a
two-factor account always got the short session.

The signed-in user's own account — profile, photo (`users.avatarUrl`, an
upload URL), password, two-factor, devices — is `/auth/*` and the
`/dashboard/account` page, with no permission decorator: every route acts
only on the caller's own row. A password or two-factor change re-checks the
current password and answers a wrong one with **400, not 401** — a 401 would
send the browser into a pointless refresh-and-retry.

## Required fields must agree with the API

A form that marks only one field "(Optional)" while six more are optional is
lying, and so is a `required` attribute the server does not enforce. Three
things have to say the same thing: the Zod schema, the input's `required`, and
the label.

Blank numeric inputs are the sharp edge — an empty box sends `""`, which
`Number('')` turns into **0**. The API rejects that for required fields and
treats it as absent for optional ones, but the form should not send it in the
first place.

**Build every payload with `src/lib/form.js`** — `optionalText(value, {
editing })` and `optionalNumber(value, { editing })`. A blank box is
`undefined` on create (leave the default) and **`null` on edit** (clear what is
stored); an unparseable number is omitted rather than sent as `NaN`. Seven
forms had their own copy of this, and most sent `undefined` on edit, so
emptying a phone number saved "successfully" and changed nothing. Never write
a private `optional()` again.

**Who counts as a broker is `BROKER_ROLES` in `src/lib/roles.js`.** Every
broker picker and filter imports it. Eight hand-written copies disagreed about
whether an admin owns clients.

## A name used must be imported — `no-undef` is on

`export { x } from "…"` re-exports `x` **without** creating a local binding.
`lib/lead.js` did exactly that with `formatMoney` and then called it itself,
so Leads & Agents and Trip Requests passed every build and threw
"formatMoney is not defined" in the browser the moment a row rendered. The
build does not catch this; only lint does, so `no-undef` is an error in
`eslint.config.mjs`. To re-export something the file also uses, import it
and export the binding: `import { x } from "…"; export { x };`.

## Pagination is server-side

The API owns paging. Read `meta` from the response (`page`, `limit`, `total`, `totalPages`, `hasNext`, `hasPrevious`) and drive the pager from it. Never fetch a full list and slice it in the browser, and never compute `totalPages` on the client.

Use `placeholderData: keepPreviousData` so the table does not blank out between pages.
