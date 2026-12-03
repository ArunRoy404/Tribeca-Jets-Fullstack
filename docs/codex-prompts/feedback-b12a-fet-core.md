# Codex prompt — Feedback B12a: FET Accounting core, Accountant role

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

FET Accounting is Ari's highest-priority request (`reviews/19.11.2026.md`,
"FET Accounting", items 1–13), settled by his answers of 2 Dec
(`reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`, Q1–Q4). It is split
in two: **B12a (this brief) is the ledger** — entries, statuses, the FET
mode per trip, corrections, paying the IRS, the dashboard, reminders and
the Accountant login. **B12b** adds reports and "Send to Accountant".
Plus one small fix from B8 (item 8).

| # | Item | Source |
|---|---|---|
| 1 | `FET` permission module; **`ACCOUNTANT`** role shut out of everything else | 19 Nov header; Q4 |
| 2 | FET mode per trip and quote: **added / included / not applicable**, defaulted from the itinerary, override needs a permission | items 4; Q2 |
| 3 | **`FetEntry`** — one per client payment, FET allocated proportionally | items 1, 3; Q1 |
| 4 | Three separate statuses — collected, reported, paid to IRS; **mark paid to IRS** with date and amount | items 5; Q4 |
| 5 | Corrections without overwriting a reported entry — `FetAdjustment` | item 11 |
| 6 | FET dashboard: stages, totals by month and quarter, filters | item 6 |
| 7 | Reminders −3 days, on the day, after it while unsent; the due days a setting | items 2, 7 |
| 8 | B8 follow-up: clients "Referred by" someone **show in the Referrals section** | 19 Nov Clients item 2 |

Read AGENTS.md in full first. Most in play: "Permissions are per person",
"Authority is never a role check in a service" (and the grant-migration
rule), "Never store a figure beside the parts it is computed from" and its
**snapshot exception**, "A balance is summed, never stored — money in
cents", "A computed state is filtered by computing it", "Which date a money
figure counts by is fixed", "A setting is read by the module it governs",
the notification bullets and B10's reminder line, "Every file export goes
through `common/export/tabular.ts`" (B12b), and "Never display a number the
data did not supply".

## What exists today (read it before changing it)

- Trips and quotes carry `fetEnabled` (default true) and `fetRate`
  (`Decimal(6,5)`, default 0.075, seeded from Settings since B1).
  `priceQuote()` (`quotes.pricing.ts`) charges FET on the base charter
  price only; since B11 it takes `credits` and returns `taxableBase`,
  `amountDue`. **There is no "FET included" mode.**
- Client payments are `InvoicePayment` rows on an `Invoice` (`amount`,
  `fetAmount`); since B11 an invoice may have no trip (FET by tick, rate
  copied from Settings). Recording, editing, withdrawing and restoring a
  payment happen in `receivables.service.ts`.
- `@StaffOnly()` refuses `isPartner(role)` in `AccessGuard`. Open reads
  (AGENTS: "Reads are open") rely on that and on reach in each service.
- Reminders: `modules/reminders/` (B10), every five minutes, `dedupeKey`
  on `notify()`.
- Reports already hide FET figures from non-admins (D10, tracker).
- Roles: `UserRole` in `prisma/schema/user.prisma`; role areas in
  `Frontend/src/lib/roles.js` (`homeFor`, `belongsIn`, `landingFor`).

## Migration (one, hand-written, read before it ships)

1. `UserRole` `ADD VALUE 'ACCOUNTANT'`.
2. `trips.fetIncluded boolean NOT NULL DEFAULT false`,
   `quotes.fetIncluded boolean NOT NULL DEFAULT false`.
3. `company_settings`: `fetDueDays int NOT NULL DEFAULT 14`,
   `fetWarningDays int NOT NULL DEFAULT 3`, `fetReminders boolean NOT
   NULL DEFAULT true`.
4. `fet_irs_payments` (`FetIrsPayment`): `paidAt date`, `amount
   numeric(12,2)`, `reference varchar(100) NULL`, `notes text NULL`, four
   audit columns, six archive columns.
5. `fet_entries` (`FetEntry`), one per client payment:
   `paymentId uuid UNIQUE` (FK `invoice_payments`, Restrict), `invoiceId`,
   `tripId NULL`, `clientId` (FKs, Restrict), `paidAt date` (the payment's
   date), `dueDate date`, `paymentAmount numeric(12,2)`, `taxableAmount
   numeric(12,2)`, `fetAmount numeric(12,2)`, `fetRate numeric(6,5)`,
   `exempt boolean DEFAULT false`, `exemptReason varchar(300) NULL`,
   `reportedAt timestamptz NULL`, `reportedById NULL`, `irsPaymentId NULL`
   (FK `fet_irs_payments`, SetNull), `notes text NULL`, four audit columns,
   six archive columns. Indexes on `(dueDate)`, `(reportedAt)`,
   `(irsPaymentId)`, `(tripId)`, `(clientId)`.
6. `fet_adjustments` (`FetAdjustment`): `entryId` (FK), `kind` enum
   `AMOUNT | REFUND | PAYMENT_DATE | EXEMPT | REOPEN | NOTE`, `fetDelta
   numeric(12,2) DEFAULT 0`, `taxableDelta numeric(12,2) DEFAULT 0`,
   `effectiveDate date`, `reason varchar(500)`, `reportedAt timestamptz
   NULL`, `reportedById NULL`, four audit columns, six archive columns.
7. **No backfill in SQL.** A one-off script `npm run fet:backfill`
   (`prisma/fet-backfill.ts`, like `bootstrap-admin.ts`) creates entries
   for live payments recorded before B12a, through the service's own
   allocation function, idempotent (skips payments that have one). Do not
   run it.

## 1. The FET module and the Accountant

**Catalogue** (`access.catalogue.ts`): module **`FET`**, label "FET
Accounting", section "Finance", actions `VIEW`, `EDIT` ("Correct entries,
override FET"), `PAY` ("Mark paid to IRS"), `EXPORT`, `SEND` (B12b uses
the last two; declare them now so roles are decided once).

**Roles** (`access.roles.ts`) — a decision per role:
- Super Admin: everything (as always).
- Admin: defaults `VIEW, EDIT, PAY, EXPORT, SEND`.
- Broker, Assistant, Referral Agent: **locked** (Ari: brokers "must not be
  able to open, view, export or email anything in FET").
- **Accountant**: reach ALL; defaults `VIEW, PAY, EXPORT`; optional
  `EDIT, SEND`; **every other module locked** (Q4: "access to FET records
  and trip dates, but no client names").
- No grant migration: FET is a new power (AGENTS' grant rule is for one
  that takes over an existing power). Say so.

**The Accountant is shut out of everything else, on the server.** Open
reads would otherwise hand them the client directory, trips and so on.
Fail closed: in `AccessGuard` (or a guard right after it), a user whose
stored role is `ACCOUNTANT` may reach **only** routes marked with a new
decorator `@OpenToAccountant()` — put it on the FET controller, `/auth/*`
routes that need a session, `/notifications*`, and the upload read route
only if B12b needs it (it should not). Everything else → **403**. Write
`isAccountant(role)` in `roles.ts` beside `isPartner` (identity, not
authority). Test: an accountant on `GET /clients`, `/trips`, `/users`,
`/airports` → 403; on `/fet/entries` → 200.

**Frontend area.** The Accountant uses `/dashboard`, but its only module is
FET: `homeFor`/`landingFor` send them to `/dashboard/fet-accounting`; the
sidebar already follows permissions; `tj_modules` lists only `FET`. The
role label "Accountant" in the role list and the Users & Roles invite
form (inviting one is `USERS · CREATE`, like any role).

## 2. FET mode per trip and quote (Q2)

**Rule (Ari):** "Determine FET applicability by the itinerary, not by the
client… do not automatically apply the domestic rate to all international
flights. Allow a per-trip selection for FET included in the quoted price,
FET added separately, or not applicable, with an admin override."

- Mode = `fetEnabled` + new `fetIncluded`:
  **added** (`true/false`, today's behaviour), **included** (`true/true`),
  **not applicable** (`false/*`, `fetIncluded` stored false).
- `priceQuote()`: with `fetIncluded`, FET is **extracted** from the taxable
  base, not added: `fetAmount = round(taxableBase × rate / (1 + rate))`,
  `totalPrice = basePrice + extrasTotal` (FET inside), and **revenue and
  profit exclude the extracted FET** (`charterRevenue = basePrice −
  fetAmount + extrasTotal`; AGENTS / tracker #4: FET is never profit).
  Credits (B11) still come off before FET. Cents throughout. Pin: base
  $10,750 included at 7.5% → FET $750, revenue $10,000; and every
  existing "added" case unchanged.
- **Default from the itinerary** on create (quote, trip, booking from a
  quote, trip request conversion): every leg's origin and destination in
  the **United States** (`Airport.country` — find how it is stored; treat
  an unknown country as domestic and say so) → added; any leg outside →
  not applicable. Computed on the server when the caller does not send the
  mode. A helper `defaultFetMode(legs)` in `trips/`, pure, tested.
- **Override:** setting a mode **different from the itinerary's default**
  needs `FET · EDIT` → 403 otherwise, naming it. Brokers can still choose
  between *added* and *included* on a domestic trip (that is pricing
  presentation, not applicability). Re-check when legs change: if the
  default flips and the stored mode was the old default, follow the new
  default; if it was an override, keep it and say so in the response.
- Quote/trip forms: a three-way "FET" control (`CommonSelect`) replacing
  the FET switch; the not-applicable / international override shown only
  with `canAccess(Module.FET, Action.EDIT)`. PDFs: "FET included" line
  reads "Includes Federal Excise Tax (7.5%): $750.00"; not applicable
  shows no FET line. Email merge fields for FET follow the same figures.

## 3. FET entries (Q1, items 1, 3)

**One entry per live client payment on an invoice that carries FET**
(`fetAmount > 0`), created in the **same transaction** as the payment,
through `FetService.forPayment(tx, payment, invoice)` called by
`ReceivablesService` (AGENTS: cross-module through the owner).

- **Allocation (Q1):** the payment's share of the invoice's FET, in cents:
  `fet = round(payment × invoiceFet / invoiceTotal)` where `invoiceTotal
  = amount + fetAmount`; `taxable = payment − fet`. This is Ari's rule
  both ways — a payment that includes FET has it carved out, never 7.5%
  added again. Ari's example: invoice $10,000 + $750; two payments of
  $5,375 → $375 FET each. **The last payment that settles the invoice
  takes the rounding remainder**, so the entries sum exactly to the
  invoice's FET. Pure functions in `fet/fet.amounts.ts`, tested.
- `dueDate = paidAt + settings.fetDueDays` (default 14 — Ari item 2,
  "payment on Nov 1 means the reminder is on Nov 15"). The rate stored is
  the invoice's rate (trip or tripless).
- **No entry** when the invoice's FET is 0 (not-applicable trips, item 4)
  or the payment has none.
- **Credits are not payments** (B11/Q3): no entry for a credit.
- **While an entry is unreported**, it follows its payment: editing the
  payment's amount or date recalculates it; withdrawing the payment
  archives the entry; restoring restores it. **Once reported** (B12b sets
  `reportedAt`; item 5's "mark sent manually" sets it now), the entry is
  **frozen** — a later change to the payment creates a `FetAdjustment`
  (kind `AMOUNT` / `PAYMENT_DATE` / `REFUND`) with the deltas instead.
  This is the snapshot exception: record it in AGENTS (see Docs).
- Entry figures are stored because a reported entry is what was told to
  the accountant and the IRS; an unreported one is kept in step in one
  function. Comment it, citing this paragraph.
- **Row scope:** FET is reach ALL for everyone who holds it. Client names
  appear in entry responses **only when the caller holds `CLIENTS ·
  VIEW`** — the Accountant never does (Q4). Entries always carry the trip
  reference, leg dates and airports, booking date, payment date, amounts,
  due date and statuses (item 1). Broker name likewise only with `USERS ·
  VIEW` or `CLIENTS · VIEW` — say which you chose.

## 4. Three statuses; paid to IRS (item 5, Q4)

- **Collected** = the entry exists and is live. **Reported** =
  `reportedAt`. **Paid to IRS** = `irsPaymentId`. Kept apart, as Ari
  asked; an entry can be reported and unpaid.
- **Mark paid to IRS** (`FET · PAY`): select entries (reported or not —
  say so on screen), enter `paidAt` and `amount` (and optional reference,
  notes) → one `FetIrsPayment` linked to them, in one transaction. The
  amount entered may differ from the entries' FET total — store what was
  paid and show the difference ("$12.40 more than the entries' FET"),
  never adjust the entries to match. Undo = archive the IRS payment
  (`FET · PAY`), which unlinks the entries; restore relinks. Audit every
  step.
- **Mark reported manually** (item 11, `FET · EDIT`): sets `reportedAt` /
  `reportedById` with a required note — for reports sent outside the
  system before B12b existed. Reopen (`REOPEN` adjustment) clears it.

## 5. Corrections (item 11)

`FET · EDIT`. Every correction is audited (`fet.*` actions on the entry).

- **Unreported entry:** notes, mark exempt (with reason — the entry stays,
  `exempt`, excluded from totals and reminders), un-exempt.
  Amounts and the payment date follow the payment and are corrected there
  (Invoices → payment), never on the entry.
- **Reported entry:** never edited. A correction is a `FetAdjustment`
  (amount, refund — full or partial, payment date, exempt, reopen, note)
  with a reason and an effective date. Adjustments are unreported until
  B12b reports them.
- The **net FET** of an entry = `fetAmount + Σ live adjustments' fetDelta`
  (computed, never stored); totals use net figures.

## 6. FET dashboard (item 6)

Route `/dashboard/fet-accounting`, `ModuleGate` `FET · VIEW`, sidebar under
Finance. API `GET /fet/entries` (paginated, `paginate`/`meta`, filters:
date range on `paidAt` or `dueDate`, `clientId`, `brokerId`, `stage`,
`reported`, `paidToIrs`, `exempt`, `archived`; sort allowlist; client and
broker filters hidden from a caller without `CLIENTS · VIEW`) and
`GET /fet/summary` (totals).

- **Stage** (computed, never stored — AGENTS): not reported and not
  exempt → **Upcoming** (due in more than `fetWarningDays`), **Due soon**
  (within it), **Ready / overdue** (due today or past); reported →
  **Sent to accountant**. Filtering by stage uses the "compute, then filter
  by ids" pattern (`stateWhere` in Receivables).
- **Totals** (item 6: collected, pending, ready, sent, outstanding) **by
  month and by quarter**, counted by **payment date** (AGENTS: cash and FET
  collected go by payment date), in the company time zone; "outstanding" =
  not paid to IRS. Net of adjustments. One pure `tally` function.
- Screen: stat tiles (2-column on mobile — AGENTS), month/quarter toggle,
  the table with a card view below `lg`, filters (shared pickers with
  `variant="filter"`), checkbox column feeding "Mark paid to IRS" and
  (B12b) "Generate report" / "Send to accountant". Entry detail sheet: the
  payment, invoice, trip (dates, airports), statuses, adjustments, audit.
  Hide every write control the caller lacks (AGENTS).

## 7. Reminders (items 2, 7)

In `modules/reminders/` (B10), a fifth kind with **its own setting**:
add `fetReminders boolean NOT NULL DEFAULT true` to the migration (item 3)
and to the Settings screen (Notifications).

- Recipients: every active user holding `FET · VIEW` (find them as B10
  finds operator-bill payers).
- **One digest per stage per day**, not one notice per entry: "3 FET
  entries due in 3 days — $1,125.00", "2 FET entries due today", "4 FET
  entries overdue and not sent to the accountant — $2,400.00". Stages:
  `dueDate = today + fetWarningDays`, `dueDate = today`, `dueDate <
  today` (overdue: **every day** while unsent — it is a tax deadline; Ari:
  "after it while the entry is still unsent"). Exempt and reported entries
  never count. Keys: `fet:<stage>:<today>`. Kinds `FET_DUE_SOON`,
  `FET_DUE`, `FET_OVERDUE`. Link to the dashboard filtered by that stage.
- The amounts are fine here: every recipient holds `FET · VIEW`.

## 8. Referred-by clients in the Referrals section (B8 follow-up)

Ari, 19 Nov: "Add an optional 'Referred by' field. **Whatever we enter
there should show in the Referrals section.**" B8 stored it on the client
but did not show it there.

- `GET /clients` gains `referred=true` (clients with source REFERRAL and
  a referrer on file) and `referredByUserId=<id>` filters — client scope
  as always.
- Desk Referrals page: a second tab **"Referred clients"** beside the
  portal referrals: client, referred by (person or typed name), broker,
  stage, created — rows link to the client. Search and pager as every
  table; card view below `lg`.
- Leads & Agents → an agent's page: their referred clients listed
  (the same query by `referredByUserId`).
- Nothing changes for the partner portal.

## Tests (vitest)

- Catalogue/roles: FET locked for Broker, Assistant, Referral Agent;
  Accountant holds only FET.
- Accountant guard: 403 on every non-FET module route sampled (clients,
  trips, users, airports, operators, quotes, invoices, reports), 200 on
  FET; client names absent from FET responses for the Accountant.
- `priceQuote` included mode (Ari-style example, credits before FET, cents)
  and every existing added case unchanged.
- `defaultFetMode`: domestic, one foreign leg, unknown country; override
  without `FET · EDIT` → 403; legs changing the default.
- Allocation: Ari's two-payment example; three uneven payments sum
  exactly to the invoice FET; included-price invoice; tripless invoice
  with FET (B11); no entry for 0 FET or a credit.
- Entry follows its payment while unreported (edit, withdraw, restore);
  frozen after reporting (adjustment written instead).
- IRS payment: links, amount difference shown, archive unlinks, restore
  relinks.
- Stage and tally pure functions, by month and quarter, net of
  adjustments, exempt excluded.
- FET digests: once per stage per day; reported/exempt excluded; off in
  settings → nothing.
- Referred clients filter and scope.

## Postman (write the builders; do not run them)

New folder **FET Accounting** with `builder_common`: list, summary, entry
detail, mark exempt / reported, adjustments, IRS payment and its archive /
restore, the 403 for a broker, the 403 for an accountant on `/clients`.
The folder creates its own probe payment and archives everything in a
teardown. Clients: `referred=true`. Settings: the new fields. Do not run
builders or Newman.

## Docs (same pass)

- `AGENTS.md`:
  - under "Never store a figure…", a second snapshot exception: "A
    **reported** FET entry is frozen; corrections are `FetAdjustment`
    rows. An unreported entry is kept in step with its payment by
    `FetService`."
  - under roles: "**The Accountant** (Q4, 3 Dec 2026) holds only FET and
    reaches only routes marked `@OpenToAccountant()`; it never sees client
    names."
  - under pricing: the three FET modes and that included FET is never
    revenue.
- `docs/MODULES.md` §26: rows for `fetDueDays`, `fetWarningDays`,
  `fetReminders` (readers named), and the FET rate row gains FET entries.
- `docs/MODULE_FEATURE_STATUS.md`: a new FET Accounting module; Quotes,
  Trips, Invoices, Referrals, Users & Roles, Settings, Notifications.
- Do **not** edit `HANDOFF.md`, `docs/FEEDBACK_TRACKER.md`,
  `docs/DEVELOPER_TEST_CHECKLIST.md`, `docs/feedback-replies/` or
  `reply-to-ari.txt`.

Then run and paste:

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

## Report

Write it to `docs/codex-reports/feedback-b12a-fet-core.txt` **as you go**
(append a line per finished item, so a stop part-way leaves a record),
with a short summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. The migration SQL in full.
4. How `Airport.country` is stored and how "United States" is detected.
5. Every route marked `@OpenToAccountant()`.
6. Decisions left to you, and anything the brief did not cover.
7. Run output (counts).
8. Confirmation: nothing committed, migration not applied, no database or
   `.env` touched, builders, Newman and `fet:backfill` not run
   (`git status`).
