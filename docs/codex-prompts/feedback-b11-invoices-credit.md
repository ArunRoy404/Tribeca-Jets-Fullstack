# Codex prompt — Feedback B11: invoices without a trip, credit before FET

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

Two answers from Ari (`reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`):

> **Q5** "Allow standalone invoices for services such as catering, ground
> transportation, Wi-Fi and other miscellaneous charges. Include an
> optional FET checkbox for taxable charges."

> **Q3** "Apply eligible credits before calculating FET, without treating
> the credit itself as a new cash payment or triggering its own 14-day
> reminder. Example: a $20,000 charter less a $5,000 eligible credit
> leaves $15,000; FET at 7.5% is $1,125, for a total of $16,125. Anthony
> must confirm which credits may reduce the taxable base."

| # | ID | Item |
|---|---|---|
| 1 | R2-F4 | An invoice **may have no trip**: it belongs to a client, says what it is for, and can charge FET |
| 2 | R2-F1b | A client credit **applied to a trip** lowers what the client owes, and — when marked "before FET" (the default) — lowers the FET too |

This replaces the old plan's "credit as a payment" design: **a credit is
never an `InvoicePayment`.** Plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md`
→ "Re-plan" → B11. **One migration.**

Read AGENTS.md in full first. Most in play: "Never store a figure beside
the parts it is computed from" (and its snapshot exception), "A balance is
summed, never stored — and money is counted in cents", "A computed state
is filtered by computing it", "Which date a money figure counts by is
fixed", "A module whose rows hang off a trip inherits the trip's scope",
"Cross-module reads go through the owning module's service", "Required
fields must agree with the API", and "A setting is read by the module it
governs" (the FET rate).

## What exists today (read it before changing it)

- `Invoice` (`prisma/schema/receivable.prisma`): `tripId` **required**,
  `clientId`, `amount`, `fetAmount` (typed by the person, default 0),
  `status DRAFT | SENT | CANCELLED`, `issuedAt`, `dueDate`, `notes`,
  `wireInstructions`; payments in `InvoicePayment`. A trip's invoices may
  not exceed the trip total (the "ceiling" in `receivables.service.ts`
  `create`/`update`). Scope comes from the trip
  (`TripsService.billingTarget` / `visibleWhere`).
- `ClientCredit` is a ledger (`CREDIT` / `APPLICATION`), balance summed in
  `client-credits.balance.ts`; an APPLICATION may carry `appliedToTripId`
  (`assertTripLink`). **Nothing reads `appliedToTripId` for money today** —
  an applied credit changes no trip figure.
- Trip money is `priceQuote()` in `modules/quotes/quotes.pricing.ts`, read
  through `trips/trips.figures.ts` (`priced`, `tallyTrips`). FET is on the
  base charter price only; `totalPrice = base + FET + extras`;
  `grossProfit = base + extras − operator cost`.
- Code that assumes an invoice has a trip (grep `trip` in each, there may
  be more): `receivables.service.ts`, `email-templates/emails.service.ts`
  (merge fields, mark sent), `dashboard.service.ts`,
  `transactions.service.ts`, `reports/`, `client-portal`, `reminders`
  (B10: invoice → trip's broker), `whatsapp/whatsapp.tools.ts`
  (`billRow.trip` is **non-null** in its Zod row — a tripless invoice
  would make `list_invoices` fail), `whatsapp.actions.ts`, the invoice
  PDF, and the frontend `lib/` invoice mapper, table, card and detail.

## Migration (one, hand-written, read before it ships)

1. `invoices.tripId` → `DROP NOT NULL` (the FK stays, `Restrict`).
2. `invoices.description varchar(300) NULL` — what a tripless invoice is
   for ("Catering for 12 Dec", "Ground transport, Miami").
3. `invoices.fetRate numeric(6,4) NULL` — item 1's FET rate (below).
4. `client_credits.beforeFet boolean NOT NULL DEFAULT true`.
5. A `CHECK` that a tripless invoice has a description:
   `CHECK ("tripId" IS NOT NULL OR "description" IS NOT NULL)`. Declare
   nothing Prisma cannot model in the schema; say in the report how the
   check is kept (a comment in the schema pointing at the migration).

## 1. Invoices without a trip (Q5)

**Model.** `tripId` optional. Without a trip: `clientId` and
`description` are required (400 naming the field), and the invoice may
**charge FET**:

- The create/update DTO gains `chargeFet: boolean` (create default
  false) — meaningful only without a trip (400 if sent with a `tripId`:
  trip invoices keep today's typed `fetAmount`).
- When `chargeFet` is true the server sets `fetRate` from
  `settings.read()` **on create** (a default seeds a record; AGENTS rule 3
  — changing the company FET rate later never rewrites this invoice) and
  writes `fetAmount = round-half-up(amount × fetRate)` in cents, through
  one pure function in `receivables.amounts.ts`. On any update that
  changes `amount` or `chargeFet`, the server writes `fetAmount` again
  from the stored `fetRate` (setting `fetRate` from settings if FET is
  newly ticked; clearing both when unticked). **`fetAmount` is never
  accepted from the caller on a tripless invoice** (400).
  Why it is stored: an invoice is a document issued to the client and the
  FET on it is what was billed; every sum already reads `fetAmount`. The
  server keeps it in step in one function — say so in a comment, citing
  this paragraph.
- **No ceiling** without a trip.
- **Scope:** a tripless invoice is visible exactly when its **client** is
  (`ClientsService.visibleWhere(user)`); a trip invoice keeps the trip's
  scope. The list `where` combines both with an explicit `OR` inside an
  `AND` (AGENTS: "Never spread two `OR`s into one `where`").
  `RECEIVABLES · CREATE` creates either kind; picking a client checks it
  exists, is live and is within reach (AGENTS: "A write re-checks what was
  picked") — a 400 naming the field.
- **Changing kind:** an invoice cannot move between "with trip" and
  "without trip" after creation (400) — cancel and re-raise.
- Filters: `?trip=none` (or a boolean `withoutTrip`) on the list, in the
  DTO's enum style; the table filter offers "No trip".

**Everything that read `invoice.trip`** handles null, **without inventing
a value** (AGENTS: "Never display a number the data did not supply"):

- Lists, cards, detail, PDF, portal: show the description in place of the
  trip; "—" in a Trip column.
- Email merge fields: trip fields **stay as their token and are named**
  as missing (the existing rule) — never blanked.
- Reminders (B10): a tripless invoice tells the **administrators** only.
- Transactions: movement `trip: null` (already nullable).
- WhatsApp: make the invoice row schemas accept a null trip and print the
  description; keep the field allowlist.
- **Reports:** revenue, profit and margin stay **trip money counted by
  departure** (AGENTS: fixed date rule) — a tripless invoice is not trip
  revenue and has no cost. Add one figure, **"Other invoiced (no trip)"**,
  the sum of live, non-cancelled tripless invoices' `amount` **by
  `issuedAt`** in the window (draft included? **no** — sent only), on
  Reports and its export. Cash collected, FET collected and outstanding AR
  already go by payment date / today and must include tripless invoices —
  check they do. Dashboard: outstanding AR includes them.
- Commissions: none (no trip).

**Screen.** The New Invoice form gets "Trip" / "No trip (other charges)".
No trip → Client picker (`ClientPicker`, required), Description
(required), Amount, **"Charge FET (7.5%)"** checkbox — the label shows the
rate from `useDeskDefaults()`, and the FET figure shown is the one the
server returns after save (no JavaScript arithmetic — AGENTS: the frontend
never re-derives money). With a trip, the form is as today.

## 2. Credit before FET (Q3)

**Rule.** A live `APPLICATION` with `appliedToTripId` lowers that trip's
money. `beforeFet` (default **true**, Ari's intended workflow) says
whether it reduces the **taxable base** or only the amount due:

```
creditBeforeFet = Σ live applications on the trip with beforeFet
creditAfterFet  = Σ live applications on the trip without
taxableBase     = basePrice − creditBeforeFet
fetAmount       = fetEnabled ? round(taxableBase × fetRate) : 0
totalPrice      = basePrice + fetAmount + extrasTotal        (the price, FET included)
creditApplied   = creditBeforeFet + creditAfterFet
amountDue       = totalPrice − creditApplied                 (what the client pays in cash)
grossProfit     = basePrice + extrasTotal − operatorCost      (unchanged)
```

Ari's example: base 20,000, credit 5,000 before FET → taxable 15,000,
FET 1,125, total price 21,125, credit 5,000, **amount due 16,125**. Pin it
in a test.

- **`priceQuote()` gains an optional `credits: { beforeFet, afterFet }`**
  (default zero), returning `taxableBase`, `creditApplied`, `amountDue`
  as well. With zero credits every existing figure is identical — quotes
  and `QuoteVersion` never pass credits. Arithmetic in **integer cents**
  (AGENTS: money in cents; reuse the cents helpers, no float).
- **Profit is not reduced by a credit** — the credit is money the client
  already paid Tribeca, not a discount. State this in a comment; it is our
  assumption until Anthony confirms (it is in `reply-to-ari.txt`).
- **The trip reads its credits through the owner**:
  `ClientCreditsService.appliedToTrips(tripIds)` → per trip
  `{ beforeFet, afterFet }` in cents. Every place that prices a trip
  (`trips.figures.ts` `priced` / `tallyTrips`, the trip detail and list,
  Reports, Dashboard, the trip PDF/itinerary money if any, Receivables'
  ceiling and `uninvoiced`, commissions if they read trip profit) passes
  them in — one helper, not a copy per caller. Grep `priceQuote(` and
  `priced(` and list every caller in the report.
- **Receivables ceiling** uses **`amountDue`**, not `totalPrice`: a trip
  paid partly with credit can only be invoiced for the rest. Its message
  says so ("… after $5,000.00 of credit").
- **Guards on the credit side** (`client-credits.service.ts`, on create,
  update **and restore** — AGENTS: a guard on a balance is re-applied on
  restore):
  - an application with `beforeFet` may not take the trip's
    `creditBeforeFet` above its `basePrice` (400: "Credit before FET
    can't exceed the charter price of TJ-…");
  - total credit applied to a trip may not exceed its `totalPrice`;
  - the existing balance guard stays.
  - `beforeFet` is meaningful only with `appliedToTripId` (ignored and
    stored as true otherwise — say so).
- **Not a payment:** no `InvoicePayment`, no movement in Transactions'
  cash, no reminder, no change to invoice status. The trip's payment state
  (`tripPayment`, B3/B6) compares invoiced/paid against `amountDue`.
- **Audit:** applying, editing, withdrawing or restoring a trip credit
  writes `trip.credit_applied` / `…_changed` / `…_withdrawn` /
  `…_restored` on the **Trip** (metadata: amount, beforeFet, credit id —
  not the reason text), so the trip timeline says it, in addition to the
  ledger's own audit.

**Screens.**
- Client → Credit tab, "Apply to a trip": a **"Reduce the taxable amount
  (before FET)"** checkbox, ticked by default, with the help line "Credit
  comes off the charter price before FET is worked out. Untick only if
  your accountant says this credit must not reduce the taxable amount." Shown only when a trip is picked.
- Trip detail → financials: when credit is applied, show "Credit applied
  −$X (before FET)" / "(after FET)", "FET on $taxableBase", and **"Amount
  due"** — all from the API's figures. No credit → nothing new shown.
- Invoice form for a trip: the "remaining to invoice" hint uses the API's
  `amountDue`.

## Tests (vitest)

- `priceQuote`: Ari's example; zero credits → identical to today (snapshot
  a few existing cases); after-FET credit leaves FET unchanged; cents
  rounding on odd amounts.
- Tripless invoice: create without trip needs client + description;
  `chargeFet` sets `fetRate` from settings and `fetAmount` in cents;
  changing the settings rate later does not change it; changing `amount`
  recomputes it; `fetAmount` sent → 400; kind cannot change; scope by
  client (a broker with OWN reach sees their client's tripless invoice and
  not another's); the list `where` keeps scope and search in one `AND`.
- Ceiling uses `amountDue`.
- Credit guards on create, update and restore; audit on the Trip.
- WhatsApp `list_invoices` with a tripless row.
- Reports: "Other invoiced" by `issuedAt`, sent only; trip revenue
  unchanged by a tripless invoice.

## Postman (write the builders; do not run them)

Receivables: create without a trip (with and without FET), 400s
(no client, no description, `fetAmount` on tripless, `chargeFet` with a
trip, kind change), and the ceiling message with credit. Client Credits:
`beforeFet` in the body; the over-the-charter 400. Teardown archives the
probes; anchor on seed-written rows only. Do not run builders or Newman.

## Docs (same pass)

- `AGENTS.md`, under "A balance is summed, never stored": one paragraph —
  "A credit applied to a trip is not a payment. It lowers the trip's
  amount due and, when `beforeFet` (default), its taxable base, in
  `priceQuote`; profit is unchanged (Ari Q3, 3 Dec 2026; Anthony to
  confirm)." And under invoices: "An invoice may have no trip (Ari Q5):
  scoped by its client, needs a description, may charge FET at the rate
  copied from Settings on creation; it is not trip revenue."
- `docs/MODULE_FEATURE_STATUS.md`: Invoices, Client Credits, Trips,
  Reports, Dashboard, Transactions.
- `docs/MODULES.md` §26: the FET-rate row names the tripless invoice as a
  reader.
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

Write it to `docs/codex-reports/feedback-b11-invoices-credit.txt`, with a
short summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. The migration SQL in full.
4. Every caller of `priceQuote(` / `priced(` and whether it now passes
   credits (and why not, where not).
5. Every place that read `invoice.trip`, and what it does with null.
6. Decisions left to you, and anything the brief did not cover.
7. Run output (counts).
8. Confirmation: nothing committed, migration not applied, no database or
   `.env` touched, builders and Newman not run (`git status`).
