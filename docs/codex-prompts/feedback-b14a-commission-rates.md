# Codex prompt — Feedback B14a: broker commission rates and their history

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

**Prerequisite: B13 is built** (a trip's `profit` is gross profit less its
included expenses, read through `TripsService.pricedRows`; commissions
read `profit`). Read `docs/codex-prompts/feedback-b13-expenses-receipts.md`
and its report first.

---

## What this batch is

Ari's additional requests A1 and A2 of 2 Dec
(`reviews/Tribeca_Jets_CRM_Additional_Developer_Notes.pdf`). B14 is split
in two: **B14a (this brief)** is the rates, the automatic broker
commission, the per-booking override, net profit and the history.
**B14b** is trip transfer and the commission split it needs.

> **A1** "Admin should be able to configure individual commission
> structures for each broker… Set separate commission percentages for
> broker-generated leads and Tribeca Jets-generated leads. Adjust or waive
> the management fee for each broker. Override commission percentages on
> individual bookings when necessary. Automatically calculate broker
> commissions and Tribeca Jets net profit using the applicable settings.
> Restrict commission changes to Admin. Changes to default rates must not
> retroactively affect previously confirmed bookings."

> **A2** "Maintain a permanent, searchable history of all changes to
> broker commission settings and booking-level overrides. Record the
> broker, affected booking (if applicable), previous and new commission
> percentages or management fees, and the reason for the adjustment.
> Record the authorizing Admin, date and time of each change, and its
> effective date. Make the audit history available to Admin within the
> broker profile and relevant booking; prevent existing history from being
> edited or deleted."

| # | Item | Source |
|---|---|---|
| 1 | `COMMISSIONS · EDIT` ("Set rates & overrides"), with its grant migration | A1 "restrict to Admin" |
| 2 | **Broker rates**: own-lead %, Tribeca-lead %, management fee %, each change dated and reasoned, append-only | A1, A2 |
| 3 | **Lead origin** on each booking: broker- or Tribeca-generated | A1 |
| 4 | **Automatic broker commission** at booking, copying the rates in force | A1 |
| 5 | **Per-booking override**, with a reason | A1, A2 |
| 6 | **Tribeca net profit** on the trip and in Reports | A1 |
| 7 | **Commission history**: one searchable, permanent record; on the broker profile and the booking | A2 |

**Decisions taken for Ari (stated in `reply-to-ari.txt` §2 — build them
as written here):**

- **Lead origin** is set on each booking, **pre-filled from the client's
  lead source** with the fixed mapping in item 3, and changed only with
  `COMMISSIONS · EDIT`, with a reason.
- **The management fee is a percentage of the trip's profit, set per
  broker (0 = waived), kept by Tribeca and taken off before the broker's
  percentage is applied.** "Profit" is B13's profit after included
  expenses.
- **The commission is created at booking** and copies the rates in force
  on the booking date. Changing a broker's rates never changes a booking
  already made (A1).
- **A rate change carries an effective date, today or later** — a
  change can be scheduled ("from 1 January"). It cannot be back-dated: a
  booking already made keeps its copied terms, so a past date would change
  nothing and mislead. To correct a past booking, override that booking.
- **Net profit** = profit after included expenses − every live,
  non-cancelled commission on the trip (broker, referral agent, client,
  other).
- **A broker sees their own current rates, read-only**; the history is
  for holders of `COMMISSIONS · EDIT` (A2: "available to Admin").

Plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan" → B14. **One
migration.**

Do **not** read AGENTS.md in full — it is long and every batch paid for it. Read only the sections named here (search by heading), plus any section a file you change points you to. Most in play: "Authority is never a role
check in a service" and **its grant-migration rule** (a new action that
takes over an existing power ships with a migration that grants it to
everyone who held that power), "Never store a figure beside the parts it
is computed from" and its snapshot exception, "A setting… a default seeds
a new record; it never rewrites an old one" (the same rule for rates),
"Five models are exempt" from the audit columns (two more here, each
needing its line), "Money in cents", "Which date a money figure counts
by", "The referral agent is a partner" (`partnerView` never carries
profit), and "Never build an update schema with `.partial()`".

## What exists today (read it before changing it)

- `Commission` (`prisma/schema/commission.prisma`): one trip, one payee
  (`recipientType` REFERRAL_AGENT / BROKER / CLIENT / MANUAL), `brokerId`
  (whose list it sits on), `basis` (PERCENT_OF_PROFIT / FLAT_FEE /
  CUSTOM), `percentage`, `amount`, `finalAmount`, status PENDING →
  EARNED (on trip completion, `commissions.completion.ts`) → PAID.
  Estimates are computed on every read (`commissions.amounts.ts`); after
  B13 they read the trip's `profit`.
- **Broker commissions are added by hand** today, as `recipientType:
  BROKER` rows. Only referral agents have a standing structure, on the
  user row (`commissionBasis` / `commissionPercentage` /
  `commissionAmount`, set through `PATCH /users/:id` with `USERS · EDIT`,
  copied at creation — `raiseForReferral`).
- Commission writes: `CREATE` ("Raise commissions") covers creating and
  editing terms; `PAY` covers payment fields; `ARCHIVE`. Broker and
  Assistant hold none of them (Broker: `VIEW` only, OWN).
- `Client.leadSource` (DIRECT, TRAVEL_AGENT, FACEBOOK_GROUP_1,
  FACEBOOK_GROUP_2, REFERRAL, WEBSITE, OTHER), `originatingBrokerId`,
  `referredByUserId` / `referredByName` (B8).
- Trips are created by `TripsService.create`, `bookFromQuote` and the
  trip-request conversion (B4) — find every path that inserts a trip.
- The broker profile is `/dashboard/users-roles/[userId]`; Leads & Agents
  has `/dashboard/leads-agents/[agentId]`. Brokers are `BROKER_ROLES`
  (BROKER, ADMIN, SUPER_ADMIN — `assertBroker` on the backend,
  `src/lib/roles.js` on the frontend).

## Migration (one, hand-written, read before it ships)

1. Enum `LeadOrigin`: `BROKER`, `TRIBECA`.
2. `trips.leadOrigin LeadOrigin NULL` — null on trips booked before B14a
   (never guessed for them; the screen says "Not set").
3. `broker_commission_rates` (`BrokerCommissionRate`), **append-only**:
   `brokerId uuid NOT NULL` (FK users, Restrict), `effectiveFrom date NOT
   NULL`, `ownLeadPercent numeric(5,2) NOT NULL`, `tribecaLeadPercent
   numeric(5,2) NOT NULL`, `managementFeePercent numeric(5,2) NOT NULL
   DEFAULT 0`, `reason varchar(500) NOT NULL`, `createdAt`,
   `createdById` (SetNull). **No** `updatedAt`/`updatedById`, **no**
   archive columns. Index `(brokerId, effectiveFrom DESC, createdAt
   DESC)`. CHECKs: each percent between 0 and 100.
4. `commissions`: `leadOrigin LeadOrigin NULL`, `managementFeePercent
   numeric(5,2) NULL`, `rateId uuid NULL` (FK `broker_commission_rates`,
   SetNull — which rate row the terms were copied from), `overridden
   boolean NOT NULL DEFAULT false`.
5. `commission_changes` (`CommissionChange`), **append-only**: `kind`
   enum `CommissionChangeKind` `RATE | OVERRIDE | LEAD_ORIGIN` (B14b adds
   `TRANSFER`, `SPLIT`),
   `brokerId uuid NULL` (FK users, SetNull), `tripId uuid NULL` (FK trips,
   Restrict), `commissionId uuid NULL` (FK commissions, SetNull), `before
   jsonb NOT NULL`, `after jsonb NOT NULL`, `reason varchar(500) NOT
   NULL`, `effectiveDate date NOT NULL`, `createdAt`, `createdById`
   (SetNull). Indexes `(brokerId, createdAt DESC)`, `(tripId, createdAt
   DESC)`, `(createdAt DESC)`. No update or archive columns.
6. **Grant migration** (item 1): add `"EDIT"` to `users.permissions ->
   'COMMISSIONS'` for every user whose stored set holds `COMMISSIONS ·
   CREATE` (null sets read as role defaults and need nothing). Idempotent.
   Copy the shape of the B3/B9 permission migrations.
7. No rates are seeded; a broker without one simply gets no automatic
   commission. The **dev seed** may add rates for `broker@example.com`
   (anchor on the seed's own rows).

**Both new tables are exempt from the four audit columns and the archive
trail**, and AGENTS must say so in the same pass (two new lines in "Five
models are exempt", each with its reason: written once, never edited —
the history A2 asks for is exactly a record nobody can change). The
service never calls `update` or `delete` on either; add a test that greps
the module for it, or a unit test on the service's surface.

## 1. `COMMISSIONS · EDIT` (A1: "restrict commission changes to Admin")

Catalogue: add `EDIT` to Commissions, label **"Set rates & overrides"**.
Roles: Admin default; **locked** for Broker, Assistant, Referral Agent,
Accountant.

What it guards — **every change to how much a broker earns**:
- creating a rate change (item 2);
- changing a booking's lead origin (item 3);
- overriding a broker commission's percentage or fee, **or** editing the
  terms of any row whose `rateId` is set (item 5).

`CREATE` keeps raising commissions by hand and editing hand-raised rows'
terms, exactly as today. The grant migration (Migration 6) keeps every
current `CREATE` holder able to change broker commission terms, so
nobody silently loses a power (AGENTS' grant rule) — say this in the
report.

Referral-agent structures stay on `PATCH /users/:id` under `USERS · EDIT`
— unchanged in this batch; note it in the report as a candidate to move
under `COMMISSIONS · EDIT` later.

## 2. Broker rates (A1, A2)

- `GET /commissions/rates?brokerId=` → `{ current, scheduled[],
  history[] }`: the row in force today (company time zone), the rows
  with `effectiveFrom` after today, and every row (paginated). **The rate
  in force on a day** = the row with the greatest `(effectiveFrom,
  createdAt)` where `effectiveFrom ≤ day`. One pure function,
  `rateOn(rows, day)`, in `commissions/commissions.rates.ts`, tested.
  - A caller with `COMMISSIONS · EDIT` reads any broker.
  - **A broker reads only their own `current`** (no scheduled, no
    history — those are the admin's working notes). Anyone else: 404.
  - The Accountant and partners: refused (the controller is not
    `@OpenToAccountant()`; `isPartner` → 403 on this route — it is desk
    data; use the same mechanism as `@StaffOnly()` for this one route,
    since the commissions controller as a whole is not `@StaffOnly()`).
- `POST /commissions/rates` (`EDIT`) — `{ brokerId, ownLeadPercent,
  tribecaLeadPercent, managementFeePercent, effectiveFrom, reason }`.
  `brokerId` is checked with `assertBroker` (live, not suspended);
  percents 0–100 with at most two decimals; `effectiveFrom` ≥ today in
  the company zone (400 "A rate change can start today or later. To
  change a booking already made, override that booking."); `reason`
  required, 3–500 chars. Inserts the rate row **and** a
  `CommissionChange` (`RATE`, `before` = the row in force on
  `effectiveFrom` or null, `after` = the new figures, `effectiveDate =
  effectiveFrom`) in one transaction, plus an audit row on the User
  (`user.commission_rate_changed`, no reason text in metadata).
- A scheduled change is cancelled by adding another change for the same
  date (the later-created row wins). No delete — say so on screen.

## 3. Lead origin (A1)

- Pure `leadOriginFor(leadSource)` in `commissions.rates.ts`:
  **TRIBECA** for `WEBSITE`, `FACEBOOK_GROUP_1`, `FACEBOOK_GROUP_2`,
  `REFERRAL`; **BROKER** for `DIRECT`, `TRAVEL_AGENT`, `OTHER`. This is our
  mapping, stated to Ari; keep it in one table in that file with a
  comment saying so.
- Every trip-insert path sets `trips.leadOrigin` from the trip's client
  **on the server** (the body never sends it on create).
- `PATCH /trips/:id/lead-origin` (`COMMISSIONS · EDIT`; the trip must be
  in reach) — `{ leadOrigin, reason }`. In one transaction: update the
  trip; write a `CommissionChange` (`LEAD_ORIGIN`, before/after,
  `effectiveDate` = today); **if the trip's automatic broker commission
  is PENDING and not overridden**, re-copy its `percentage` from the
  **same rate row** (`rateId`) for the new origin and record that in the
  same change's `after`. An EARNED/PAID or overridden commission is left
  alone and the response says so (`commissionUnchanged: true`, with the
  reason). Audit on the Trip (`trip.lead_origin_changed`).
- The trip detail shows the origin ("Broker-generated" /
  "Tribeca-generated" / "Not set") to anyone with `TRIPS · VIEW_MONEY`;
  the change control only with `COMMISSIONS · EDIT`.

## 4. The automatic broker commission (A1)

`CommissionsService.raiseForBooking(tx, trip, actorId)`, called **in the
trip's create transaction** by every trip-insert path, and again when a
trip with no broker gets its first one (B14b routes later broker changes).

- Needs: an assigned broker, a `leadOrigin`, and a rate in force for that
  broker **on the booking date** (the trip's `createdAt` day in the
  company zone). Missing any → nothing is raised (the desk adds one by
  hand, as today); never a guessed rate.
- Writes one `Commission`: `recipientType BROKER`, `recipientUserId` =
  `brokerId` = the broker, `basis PERCENT_OF_PROFIT`, `percentage` = the
  rate's own-lead or Tribeca-lead figure, `managementFeePercent` copied,
  `leadOrigin` copied, `rateId`, `overridden false`, status PENDING.
  Audit `commission.raised_for_booking` with the trip reference.
- **Never twice:** skip when the trip already has a live BROKER row with a
  `rateId` (two concurrent paths, a resubmitted create). Guard it inside
  the transaction.
- **A rate change later never touches it** (copied at creation; A1 "must
  not retroactively affect").
- Existing trips get nothing automatically (no backfill). An admin can
  raise one by hand as today.

**Amounts** (`commissions.amounts.ts`, pure, cents):

```
profit         = the trip's profit (B13: after included expenses); null until known
feeCents       = round(max(0, profit) × managementFeePercent / 100)
brokerBase     = max(0, profit) − feeCents
commission     = round(brokerBase × percentage / 100)
```

`CommissionTerms` gains `managementFeePercent` (null = 0); the response
gains `managementFee` (the amount Tribeca keeps, null when profit is
null). A flat-fee or custom row ignores the fee (`termsProblem` refuses a
fee on them: 400). Example to pin: profit $10,000, fee 10%, rate 30% →
fee $1,000, commission $2,700.

`partnerView` is unchanged (no fee, no profit — an agent's commission
never carries a management fee anyway).

## 5. Per-booking override (A1, A2)

`PATCH /commissions/:id` with `percentage` and/or `managementFeePercent`
on a row with `rateId` (or `recipientType BROKER`) now requires
`COMMISSIONS · EDIT` **and a `reason`** (new optional DTO field, required
in this case — 400 naming `reason`). The service sets `overridden: true`
and writes a `CommissionChange` (`OVERRIDE`, `before`/`after` = the
terms, `tripId`, `commissionId`, `brokerId`, `effectiveDate` = today) in
the same transaction as the update. Overriding an EARNED commission is
allowed (it is still unpaid); a PAID one is refused (400 "This commission
was paid. Record a correction as a new commission."). "Reset to the
broker's rate" = an override back to the copied figures, with a reason;
`overridden` stays true (it was decided by a person).

## 6. Tribeca net profit (A1)

- `CommissionsService.valuesByTrip(tripIds)` → per trip, the cents sum of
  live, non-cancelled commission values (an unvalued row — a share of an
  unknown profit — makes the sum `null`). Owner lookup, one query.
- Pure `netProfit(profit, commissionsCents)` → null when either is null.
- **Trip detail** (with `TRIPS · VIEW_MONEY`): Gross profit → Expenses
  (included) → Profit after expenses → Commissions −$X (with the broker's
  line: rate, origin, management fee kept) → **Tribeca net profit**. All
  from the API.
- **Reports**: summary gains `commissions` and `netProfit` (by departure,
  through `tallyTrips` — extend `TripTally` with `commissions` and
  `netProfit`, fed by the owner lookup inside `pricedRows`' caller, not a
  second sum); broker ranking gains commission and net profit columns;
  the export includes them. Hidden from a caller without `COMMISSIONS ·
  VIEW` (null, no column).
- The Dashboard is unchanged in this batch (say so).

## 7. History (A2)

- `GET /commissions/history` (`EDIT`): paginated, newest first;
  filters `brokerId`, `tripId`, `kind`, `from`/`to` on `createdAt`;
  `search` across the reason, the trip reference (`TJ-1048`) and the
  broker's name (one `AND` with the filters). Each row: kind, broker,
  trip reference, commission reference, before → after (rendered as
  "Own-lead 30% → 35%" on screen from the JSON's named keys), reason,
  effective date, by whom, when.
- There is **no** `PATCH`, `DELETE` or archive route for history or
  rates (A2: "prevent existing history from being edited or deleted").
- **Broker profile** (`/dashboard/users-roles/[userId]`, for a user in
  `BROKER_ROLES`): a **"Commission"** tab, shown with `COMMISSIONS ·
  EDIT` — current rates, scheduled changes, "Change rates" dialog (three
  percents, effective date — `DatePicker`, today minimum — reason), and
  the history table filtered to the broker. The broker's own My Account
  page shows their **current** rates read-only (from `GET
  /commissions/rates?brokerId=<me>`) — nothing else.
- **Booking** (trip detail, commission card): the trip's history rows
  (`tripId` filter), with `EDIT` only.
- **Commissions page**: a "Rate history" tab with `EDIT`, the full
  searchable list.

## Tests (vitest)

- Catalogue: `EDIT` locked for Broker, Assistant, Referral Agent,
  Accountant; the grant migration's SQL against a fixture (CREATE holders
  gain EDIT; null sets untouched; idempotent).
- `rateOn`: before any row → null; same-day replacement (later created
  wins); a scheduled row is not in force until its day.
- Rate creation: back-dated → 400; reason required; non-broker → 400;
  writes rate + change in one transaction.
- `leadOriginFor`: every `LeadSource` value mapped.
- `raiseForBooking`: each trip-insert path raises once with copied terms;
  no broker / no rate / no origin → none; a later rate change does not
  alter it; concurrency guard.
- Amounts: the $10,000 / 10% / 30% case; null profit → null; a loss → 0;
  fee refused on flat/custom.
- Override needs `EDIT` + reason; sets `overridden`; PAID refused;
  history row written.
- Lead-origin change re-copies a pending, non-overridden commission from
  the same rate row; leaves an overridden one; history row written.
- Net profit: commissions summed in cents; an unvalued row → null.
- History is read-only: no update/delete on either table anywhere in the
  module; search keeps scope in one `AND`.
- Partners: `/commissions/rates` and `/commissions/history` → 403;
  `partnerView` unchanged.

## Postman — not yours (Claude, in the final Postman pass)

Do not touch `Backend/postman/`. Kept so the final pass knows what to cover:
Folder **Commissions** gains: rates read (admin, own broker), rate create
(and the back-dated 400, missing reason 400, broker 403), history list and
search, override with reason (and without → 400, by a broker → 403),
lead-origin change. **A folder that changes business data it does not own
restores it exactly** (AGENTS): rates are append-only, so the folder adds
its rate change for a **probe broker it invites itself** — never
`broker@example.com`'s real rates — and the booking override on its own
probe trip, archived in a `Teardown` request. Do not run builders or
Newman.

## Docs — not yours (Claude, in review)

Do **not** edit any `.md` file (AGENTS.md, docs/, HANDOFF, the tracker, the checklist, reply-to-ari). Kept so the review knows what to write:
- `AGENTS.md`:
  - "Five models are exempt": `BrokerCommissionRate` and
    `CommissionChange`, each with its reason (A2: permanent, never edited).
  - A short section **"A broker's commission is copied at booking"** (A1,
    3 Dec 2026): rates are append-only rows with an effective date (today
    or later); the trip's automatic commission copies the rate in force
    on its booking date; lead origin from the client's lead source
    (mapping in `commissions.rates.ts`); management fee off profit before
    the percentage; every change to how much a broker earns needs
    `COMMISSIONS · EDIT` and a reason and writes a `CommissionChange`;
    net profit = profit − commissions.
- `docs/MODULE_FEATURE_STATUS.md`: Commissions, Trips, Users & Roles,
  Reports.
- `docs/MODULES.md`: the Commissions entry gains broker rates.

## Checks

While working, run only the tests for the files you touch (`npx vitest run <path>`), never the full suite. Never run a formatter over a whole file — change only the lines you need (B12b reformatted five files and buried its change in the diff). Write characters such as `·`, `—` and `→` as they are, in UTF-8; B12b wrote `?` for each. A constructor parameter whose service imports yours back is typed `Pick<X, …>` and injected with `@Inject(forwardRef(() => X))` — a class type there stops the API starting (AGENTS, "This is not the Nest/Prisma you know"; B11 shipped one, found in B13's review). Once, at the end, run:

```
cd Backend
npx prisma generate
npm run lint
npx tsc --noEmit
npm test
cd ../Frontend
npm run lint
npm run build
```

Report the counts only; do not paste the output.

## Report

Write `docs/codex-reports/feedback-b14a-commission-rates.txt` **as you go** — one line per finished item, so a stop part-way leaves a record. Keep it under 80 lines; give a three-line summary in chat.

1. Per item: done / partly / not done, and any mismatch with the code or this brief.
2. Decisions you made that this brief did not settle.
3. Every trip-insert path and where `raiseForBooking` is called in it.
4. Every route that changes commission terms and which action it now checks.
5. Check results as counts (tests, pages built). **No** command output, file list, migration SQL or `git status` — Claude reads the diff.
6. One line: nothing committed, migration not applied, no database or `.env` touched.
