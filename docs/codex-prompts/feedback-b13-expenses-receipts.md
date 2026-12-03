# Codex prompt — Feedback B13: trip expenses and receipts

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

**Prerequisite: B12a and B12b are built** (FET mode per trip,
`charterRevenue` excluding included FET, the Accountant role and
`@OpenToAccountant()`). Read their briefs and reports first; this batch
changes the same pricing path.

---

## What this batch is

Ari's 19 Nov Finance items 6 and 7 (`reviews/19.11.2026.md`), settled by
his answers of 2 Dec (`reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`):

> **19 Nov, 6** "Trip expenses. Add a dropdown with Catering,
> Transportation and Other (Other will be free text), plus an amount
> field. This is internal only and the client should not see it. It needs
> to show in Reports for accounting."

> **Q6** "Should expenses reduce trip profit and broker commission? Yes,
> but make this adjustable for each trip. Admins should be able to include
> or exclude expenses from the profit and commission calculations, with an
> option to include all or exclude all expenses."

> **Q7** "For now, only a simple option to upload a receipt photo is
> required. Additional receipt fields are not necessary at this stage.
> Upload and viewing permissions can follow the applicable role settings."

| # | ID | Item |
|---|---|---|
| 1 | R2-F6 | **Trip expenses**: Catering / Transportation / Other (text) + amount, internal only |
| 2 | Q6 | Each expense is **included in or excluded from** the trip's profit (and so every commission worked out from it); include all / exclude all per trip; changing it is its own permission |
| 3 | R2-F7, Q7 | **Receipt photo** on an expense (photo or PDF), nothing else asked; one Finance screen lists every expense and receipt — the "receipt vault" |
| 4 | — | Expenses **in Reports** and the export, counted by the trip's departure |

**Decisions taken for Ari (already in `reply-to-ari.txt` §2 — build
them as written here):**

- A receipt is attached **to an expense line**, never loose. The 19 Nov
  "Legitimate / Potential / Non-expense" classification is **not built**
  (Q7: "additional receipt fields are not necessary at this stage") — the
  include/exclude flag is the classification that changes money.
- A new expense is **included** by default (Q6: "Yes", adjustable).
- New permission module `EXPENSES`; brokers add expenses and receipts to
  their own trips and see them; **only holders of `EXPENSES · APPROVE`
  ("Include / exclude from profit")** change the flag — Admin by default,
  locked for brokers (Q6: "Admins should be able to include or exclude").

Plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan" → B13. **One
migration.**

Do **not** read AGENTS.md in full — it is long and every batch paid for it. Read only the sections named here (search by heading), plus any section a file you change points you to. Most in play: "Never store a figure beside
the parts it is computed from", "A balance is summed — money in cents",
"Which date a money figure counts by is fixed" (trip money by departure;
`tallyTrips` is the one sum), "A module whose rows hang off a trip
inherits the trip's scope", "Cross-module reads go through the owning
module's service", "Permissions are per person" (a new module is a
catalogue line and a decision per role), "Uploads are one global surface",
"Who may read a file is two columns", the referral-attachment /
Document Vault paragraph on **`openVouched`**, "Passenger weights and
luggage are operator data" (the same "never on a client document" rule
applies to expenses), and the frontend table rules (Archived tab, bulk
actions, card view below `lg`).

## What exists today (read it before changing it)

- Trip money is `priceQuote()` (`modules/quotes/quotes.pricing.ts`), read
  for trips through `tripFigures()` in `trips/trips.figures.ts` and, in
  batches, `TripsService.pricedRows()` — the **one owner lookup** that
  already threads B11's credits (`ClientCreditsService.appliedToTrips`).
  `tallyTrips()` sums revenue, FET, profit and margin for the Dashboard
  and every Reports figure.
- `grossProfit = charterRevenue − operatorCost` (null until the cost is
  in). After B12a, `charterRevenue` excludes an included FET.
- **Commissions do not go through `pricedRows`**: `commissions.service.ts`
  has its own `profitOf(trip)` calling `priceQuote` directly (it skipped
  credits because credits never change profit), and
  `commissions.completion.ts` calls `tripFigures`. Expenses *do* change
  profit, so both must move to an owner lookup in this batch.
- Nothing models an expense or a receipt today. `trips.documentUrls` was
  removed in favour of the Document Vault (AGENTS: "A record's own list of
  upload URLs is a second document store").
- Uploads: `POST /uploads/image|document` return a relative URL; a staff
  upload is `PRIVATE` by default, readable by its uploader, its owner and
  administrators. `UploadsService.openVouched(id)` is the sanctioned bypass
  when a record vouches for the file (referral attachments, the vault).

## Migration (one, hand-written, read before it ships)

1. Enum `TripExpenseCategory`: `CATERING`, `TRANSPORTATION`, `OTHER`.
2. `trip_expenses` (`TripExpense`):
   - `tripId uuid NOT NULL` (FK `trips`, **Restrict**)
   - `category TripExpenseCategory NOT NULL`
   - `description varchar(200) NULL` — required when `OTHER` (Ari: "Other
     will be free text"), optional otherwise ("Catering — Nobu, 6 pax")
   - `amount numeric(12,2) NOT NULL` (> 0)
   - `incurredOn date NULL` — the day of the expense, for the screen only;
     money is counted by the trip's departure (below)
   - `includedInProfit boolean NOT NULL DEFAULT true`
   - `receiptUploadId uuid NULL` (FK `uploads`, **Restrict**) — the
     receipt, stored by foreign key like a vault document (AGENTS: "A
     document stores its upload by foreign key")
   - four audit columns, six archive columns
   - indexes `(tripId, deletedAt)`, `(receiptUploadId)`
   - `CHECK ("category" <> 'OTHER' OR "description" IS NOT NULL)` — keep
     it as B11 kept its check (a schema comment pointing at the migration).

No backfill — no expense exists yet.

## 1. The `EXPENSES` permission module

**Catalogue** (`access.catalogue.ts`): module `EXPENSES`, label
**"Expenses & Receipts"**, section "Finance", actions `VIEW`, `CREATE`,
`EDIT`, `APPROVE`, `ARCHIVE`, `EXPORT`, `requires: [Module.TRIPS]`,
`actionLabels: { CREATE: 'Add expenses & receipts', EDIT: 'Edit
expenses', APPROVE: 'Include / exclude from profit' }`.

**Roles** (`access.roles.ts`), a decision per role:

| Role | Reach | Defaults | Optional |
|---|---|---|---|
| Admin | ALL | everything | — |
| Broker | OWN | `VIEW, CREATE, EDIT` | `ARCHIVE, EXPORT` |
| Assistant | ASSIGNED | `VIEW, CREATE` | `EDIT` |
| Referral Agent, Accountant | locked | — | — |

`APPROVE` is **locked for Broker and Assistant**: a broker deciding
whether their own expense lowers the profit their commission is worked
out from is the same conflict as approving their own trip. No grant
migration — nothing held this power before (say so in the report).

The reach is the module's, but **row scope is the trip's**, read through
`TripsService.visibleWhere(user)` — never a copy of the trip `where`.
`EDIT` on a broker edits only expenses on trips they reach; they may edit
any expense on such a trip, not only ones they typed (the trip is theirs).

Frontend `src/lib/access.js`: the module and action names; `crmNav.js`:
"Expenses & Receipts" under Finance, its module named.

## 2. Expenses (R2-F6, Q6)

Module `modules/trip-expenses/` (service, controller, DTOs, `.amounts.ts`).

**Routes** (AGENTS: "Reads are open", but this is desk money):
`@StaffOnly()` on the controller **and** `@OpenToAccountant()` **not**
added (the Accountant has no expense screen). Every `GET` additionally
needs `EXPENSES · VIEW` — **decided here, as Charter Rates was**: an
expense list is cost data, not picker data, so the open-read rule does not
apply. Say so in the controller's header comment and add Expenses to the
AGENTS list beside Charter Rates.

- `GET /trip-expenses` — paginated (`paginate`/`meta`), `searchAcross`
  description and the trip reference (`TJ-1048`), filters `tripId`,
  `category`, `includedInProfit`, `hasReceipt`, `brokerId` (the trip's),
  `from`/`to` on the trip's **departure date**, `archived`; sort allowlist
  `createdAt` (default, desc), `amount`, `incurredOn`. One `AND` for scope
  and search (AGENTS: never spread two `OR`s).
- `GET /trip-expenses/:id` — detail, loads archived rows.
- `POST /trip-expenses` (`CREATE`), `PATCH /trip-expenses/:id` (`EDIT`),
  `DELETE /trip-expenses/:id` + `POST /:id/restore` (200) +
  `POST /bulk-delete` + `POST /bulk-restore` (`ARCHIVE`, `bulkIdsSchema`,
  `bulkResult`).
- `POST /trip-expenses/include` (`APPROVE`) — body `{ tripId, ids?:
  uuid[], included: boolean }`: with `ids`, those rows; without, **every
  live expense on that trip** — Ari's "include all / exclude all". One
  transaction, one audit row on the Trip naming the count.
- `GET /trip-expenses/:id/receipt` — the receipt bytes (below).

**Rules.**

- Create: the trip must exist, be live and be within the caller's reach
  (`TripsService` owner check, a named 400 otherwise — "A write re-checks
  what was picked"); a **cancelled** trip is refused (400, "This trip was
  cancelled"); a **completed** trip is allowed (expenses often arrive
  after the flight).
- `includedInProfit` on create: **omitted unless the caller holds
  `APPROVE`** — a create or update body carrying it without `APPROVE` is
  a 403 naming the permission. Without it, the column default (true)
  applies.
- Update schema written out field by field (AGENTS: never `.partial()`);
  `OTHER` without a description → 400 naming `description`; switching
  away from `OTHER` keeps the description (it is still useful text).
- `amount` uses `money()` (two decimals, > 0) from `common/dto/numbers.ts`;
  `incurredOn` uses `calendarDate`.
- Moving an expense to another trip: **not allowed** (400) — archive and
  re-add, as invoices do.
- Audit on the **Trip** (`trip.expense_added`, `…_changed`,
  `…_archived`, `…_restored`, `…_included`, `…_excluded`) with category
  and amount in metadata — never the description text (it can name a
  person) — so the trip timeline tells the story.

**Profit (Q6).** Included expenses come off the trip's profit; excluded
ones are recorded and reported but change nothing.

- `priceQuote()` gains an optional third argument
  `expenses: { includedCents: number }` (default zero), like B11's
  `credits`, and returns **`expensesIncluded`** and **`profit`**:

  ```
  grossProfit      = charterRevenue − operatorCost         (unchanged, null until the cost is in)
  expensesIncluded = Σ live expenses on the trip with includedInProfit
  profit           = grossProfit − expensesIncluded         (null when grossProfit is null)
  marginPercentage = profit / charterRevenue                (was grossProfit / charterRevenue)
  ```

  With zero expenses every existing figure is identical: quotes and
  `QuoteVersion` never pass expenses, so for a quote `profit ===
  grossProfit`. Cents throughout. A loss stays a loss (negative profit is
  allowed; commissions already floor at 0).
- **The owner lookup.** `TripExpensesService.includedByTrip(tripIds)` →
  `Map<tripId, cents>`. `TripsService.pricedRows()` reads it beside the
  credits and passes it to `tripFigures(row, credits, expenses)`. Every
  other caller of `tripFigures(` / `priceQuote(` with a trip row — grep
  them; at least `trips.service.ts` (lines ~459–467, ~1027, ~1066,
  ~1287–1306, ~3072), `commissions.service.ts` `profitOf`,
  `commissions.completion.ts`, the WhatsApp tools, the assistant service,
  Reports and the Dashboard through `pricedRows` — is moved onto
  `pricedRows` or given the same map. **One helper, not a copy per
  caller.** List every caller in the report with what it now passes.
- **`tallyTrips` sums `profit`, not `grossProfit`** (and margin from it).
  Reports' and the Dashboard's "Profit" therefore become profit after
  included expenses — Ari's "reduce trip profit". Add `expensesIncluded`
  and `expensesExcluded` to `TripTally` (cents-summed).
- **Commissions** read `profit` (after included expenses) for every
  `PERCENT_OF_PROFIT` estimate: `profitOf` in `commissions.service.ts`
  becomes a batched read through `TripsService.pricedRows` (or a
  `profitByTrip(tripIds)` owner method on Trips that calls it) — it must
  not keep its own `priceQuote` call. `earnOnTripCompletion` records the
  amount from the same figure. Flat-fee and custom commissions are
  unaffected. Pin with a test: a 10% commission on a $10,000-profit trip
  is $1,000; add an included $500 catering expense → $950; exclude it →
  $1,000 again.
- **Never on a client document.** Expenses do not appear on the quote,
  itinerary or invoice PDFs, client emails, merge fields, the client
  portal, or a referral agent's view; `partnerView` in commissions never
  carries them (it already carries no profit). Add a test that the
  itinerary and invoice PDF data contain no expense field.

## 3. Receipts (R2-F7, Q7)

A receipt is the photo (or PDF) on an expense line. **Nothing else is
asked for**; no classification column is added (see the decisions above).

- **Upload** through the existing global surface: the form uploads to
  `POST /uploads/document` (photos and PDFs are both documents — AGENTS'
  fixed document list includes JPG, PNG, WebP, GIF, AVIF) and sends
  `receiptUrl` (an `uploadUrl`, AGENTS) in the expense body. The service
  resolves it to the upload row, and **refuses a file the caller could
  not already read** (`UploadsService.findOne(user, id)` → 400 "That
  receipt does not exist") — exactly the Document Vault's rule, which is
  what makes the vouched read below safe. Store `receiptUploadId`.
  Replacing or clearing the receipt (`receiptUrl: null` on edit) is an
  `EDIT`.
- **Read**: `GET /trip-expenses/:id/receipt` resolves the expense in the
  caller's scope (404 otherwise — a 404, never 403, for a row they cannot
  see), then `UploadsService.openVouched(receiptUploadId)`. This is the
  **third sanctioned caller of `openVouched`**; record it in AGENTS'
  "Referral attachments are streamed through the referral" paragraph
  beside the vault. Serve it as the uploads route does (`nosniff`,
  `inline` only for images). Test that the bytes returned equal the bytes
  uploaded (AGENTS: a streaming test compares bytes, not headers).
- An archived expense's receipt still opens (the Archived tab shows it);
  archiving never touches the bytes (AGENTS).

## 4. Screens

**Trip detail → a new "Expenses" card** in the financial area, shown only
with `EXPENSES · VIEW`:

- Rows: category (label; "Other — <description>"), description, amount,
  date, receipt thumbnail (`<ImagePreview>` with
  `loader={passthroughImageLoader}`, pointing at the receipt route; a PDF
  shows a file chip that downloads), an **Included / Excluded** badge
  (`StatusBadge`), row menu (Edit, Remove — hidden without the action).
- "Add expense" (`CREATE`) opens a dialog: category (`CommonSelect`),
  description (`CommonInput`, required only for Other — the label and the
  `required` attribute say so, AGENTS "Required fields must agree with the
  API"), amount, date (`DatePicker`, `toDateInput` when editing), receipt
  (`FileUpload`, one file). Payload built with `lib/form.js`
  (`optionalText` / `optionalNumber`).
- With `APPROVE`: a checkbox per row and the two buttons **"Include all"
  / "Exclude all"** on the card header; without it, no checkboxes and no
  buttons (hide, do not disable).
- The totals line, **from the API**: "Included $X · Excluded $Y", and the
  trip's money block shows **Gross profit**, **Expenses (included)
  −$X**, **Profit after expenses** — the API's `grossProfit`,
  `expensesIncluded`, `profit`. No JavaScript arithmetic (AGENTS: the
  frontend never re-derives money).

**Finance → "Expenses & Receipts"** (`/dashboard/expenses`, `ModuleGate`
`EXPENSES · VIEW`) — the receipt vault Ari asked for under Finance:

- Table: trip (link), client, broker, category, description, amount,
  date, receipt (thumbnail / "No receipt"), included badge, created by.
  Filters as the API (trip, broker and client pickers `variant="filter"`,
  category, included, "Has receipt", departure date range). URL state
  through `useTableQueryParams`; Archived tab; bulk remove / restore;
  `PageSizeSelect`; card view below `lg`. Two tiles: included total,
  excluded total, for the filtered set (the API's `GET
  /trip-expenses/stats` with the same filters — add it, it is the module's
  own stats route).
- Export (`EXPORT`): `GET /trip-expenses/export?format=csv|xlsx` with the
  same filters, through `common/export/tabular.ts`.

## 5. Reports (19 Nov: "It needs to show in Reports for accounting")

- **Summary**: `expensesIncluded`, `expensesExcluded` beside profit;
  "Profit" is now after included expenses (label it "Profit (after
  expenses)" on screen and in the export). Counted **by the trip's
  departure** — the fixed rule for trip money (`reports.window.ts`);
  `incurredOn` is never the counting date. Say so in a comment.
- **A new section "Expenses by category"**: per category, count, included,
  excluded, total, for trips departing in the window; in the XLSX/CSV
  export as its own sheet / block.
- Hide every expense figure from a caller without `EXPENSES · VIEW`
  (null in the response, no tile, no sheet), as FET figures are hidden.
- Broker and client rankings use `profit` automatically through
  `tallyTrips` — check, and say so in the report.

## Tests (vitest)

- Catalogue/roles: `APPROVE` locked for Broker and Assistant; Referral
  Agent and Accountant locked out of the module; a partner and an
  accountant get 403 on `GET /trip-expenses`.
- `priceQuote`: zero expenses → identical to today (snapshot a few
  cases, including B11 credits and B12a included FET); included expenses
  lower `profit` and margin, not `grossProfit`; null cost → null profit.
- `tallyTrips`: sums `profit`, excluded expenses do not move it.
- Commission estimate follows included expenses (the $1,000 / $950 case);
  `earnOnTripCompletion` records the post-expense amount.
- Scope: a broker sees and edits expenses only on trips they reach; 404 on
  another broker's expense and on its receipt; create on an unreachable
  trip → 400.
- `includedInProfit` without `APPROVE` → 403; include/exclude all touches
  only live rows on that trip, audits once.
- `OTHER` needs a description (create and edit); `money()` refuses a
  third decimal.
- Receipt: a file the caller could not read is refused; the vouched read
  returns the uploaded bytes; archived expense still serves its receipt.
- Reports: expenses counted by departure; hidden without `VIEW`;
  by-category section.
- No expense field in the itinerary / invoice PDF data or in
  `partnerView`.

## Postman — not yours (Claude, in the final Postman pass)

Do not touch `Backend/postman/`. Kept so the final pass knows what to cover:
New folder **Expenses & Receipts** on `builder_common`, placed with
`collection_order.place_folder()`: list, stats, detail, create (with and
without a receipt — upload a fixture first), edit, include / exclude all,
receipt bytes, archive / restore, bulk; errors — 400 (`OTHER` without
description, three decimals, cancelled trip, unreadable receipt), 403
(broker sending `includedInProfit`, partner on the list), 404 (another
broker's expense). Anchor on seed-written rows (`broker@example.com`, a
seeded trip found by query); create its own probe expenses and archive
them in a `Teardown` request. Reports: the new fields. Do not run
builders or Newman.

## Docs — not yours (Claude, in review)

Do **not** edit any `.md` file (AGENTS.md, docs/, HANDOFF, the tracker, the checklist, reply-to-ari). Kept so the review knows what to write:
- `AGENTS.md`:
  - under "Reads are open…", beside Charter Rates: "**Expenses** (B13) is
    cost data: its reads need `EXPENSES · VIEW` and `@StaffOnly()`."
  - under "Never store a figure…": "A trip's **profit** is gross profit
    less its **included** expenses (Ari Q6, 3 Dec 2026), computed in
    `priceQuote` from `TripExpensesService.includedByTrip`; `tallyTrips`
    and every percent-of-profit commission read `profit`. Expenses never
    appear on a client document."
  - the `openVouched` paragraph: the third caller, expense receipts.
- `docs/MODULES.md`: a new module entry "Expenses & Receipts" (what it is
  and why it sits after Trips).
- `docs/MODULE_FEATURE_STATUS.md`: the new module (working / waiting);
  Trips, Commissions, Reports, Dashboard updated. The 19 Nov receipt
  classification (Legitimate / Potential / Non-expense) goes in the
  **"Waiting"** table — not built per Ari Q7, what would bring it back:
  Ari asking for it.

## Checks

While working, run only the tests for the files you touch (`npx vitest run <path>`), never the full suite. Never run a formatter over a whole file — change only the lines you need (B12b reformatted five files and buried its change in the diff). Write characters such as `·`, `—` and `→` as they are, in UTF-8; B12b wrote `?` for each. Once, at the end, run:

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

Write `docs/codex-reports/feedback-b13-expenses-receipts.txt` **as you go** — one line per finished item, so a stop part-way leaves a record. Keep it under 80 lines; give a three-line summary in chat.

1. Per item: done / partly / not done, and any mismatch with the code or this brief.
2. Decisions you made that this brief did not settle.
3. Every caller of `priceQuote(` / `tripFigures(` / `profitOf(` with a trip, and what it now passes (credits, expenses) — and why not, where not.
4. Every place `grossProfit` was read for a trip and whether it now reads `profit`.
5. Check results as counts (tests, pages built). **No** command output, file list, migration SQL or `git status` — Claude reads the diff.
6. One line: nothing committed, migration not applied, no database or `.env` touched.
