# Codex prompt — Feedback B6: emails that tell the truth, and invoices

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

Five items. **Two say the system is lying today**: Ask an Operator says
"Request sent" and sends nothing, and a quote stays "Sent" after its email
fails. The other three are about invoices. **One migration** (small; see
item 2). The tracker and plan are `docs/FEEDBACK_TRACKER.md` (R1-04, R1-05,
R2-F2, R2-F3, R2-F5) and `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` (B6).

| ID | Item |
|---|---|
| R1-04 | Ask an Operator emails the operator for real, through the shared compose form, and the email is in the sent log |
| R1-05 | When the mail worker finally fails an email, the quote, itinerary or invoice it marked Sent goes back, and the sender is told (a task) |
| R2-F3 | Email any invoice, draft or sent, with its PDF, through the compose form; it becomes Sent only when the email will be delivered |
| R2-F2 | Receivables is renamed **Invoices** (label and route); the old route redirects |
| R2-F5 | Client invoice and operator bill due dates on the Schedule calendar, in two colours, each under its own permission |

Read AGENTS.md in full first. The rules most in play:
- "An email's record says what actually happened to it": **one** compose
  form (`ComposeEmailDialog.jsx`), **one** send route (`POST /emails`), the
  mail queue, QUEUED → SENT / LOGGED / FAILED written by the worker.
  `SENT` means a mail server took it. Marking a record sent is a separate
  act from emailing it.
- "Passenger weights and luggage are operator data": they **may** go to an
  operator (that is who they are for) and **never** to a client.
- "Cross-module reads go through the owning module's service", and core
  infrastructure (`core/mail`) must not import business modules.
- "A new action or module is a line in the catalogue" — this batch adds
  **no** permission. Reuse what exists (below).
- "Fix a module when we reach it" and backwards compatibility: new DTO
  fields are optional; existing callers keep working unchanged.
- Every time on a 24-hour clock; never an invented value.

## What exists today (read it before changing it)

- `POST /emails` (`modules/email-templates/emails.service.ts`) already
  takes `clientId | operatorId` (exactly one), `tripId`, `quoteId`,
  `invoiceId`, `itineraryId`, `templateId`, and `attachPdf` (defaults on),
  checks every record through its owner and that it belongs to the
  recipient, attaches the quote / invoice / itinerary PDF, writes the row
  QUEUED and returns `willDeliver` (the driver is smtp).
- **The compose form does not mark anything.** The screen that opened it
  does, in `onSent`, by calling the record's own mark-sent mutation when
  `emailWillReachRecipient(email)`: `QuoteStatusActionsCard.jsx` (quote)
  and `SendItineraryDialog.jsx` (itinerary). Nothing marks an invoice.
- `core/mail/mail.processor.ts` settles the row and writes
  `email.sent` / `email.failed` audit entries. It knows nothing about
  quotes, itineraries or invoices, and it must stay that way.
- `EmailMessage` stores `quoteId` and `invoiceId` but **not
  `itineraryId`** (the DTO accepts it; the row drops it).
- Ask an Operator is `RequestOperatorQuoteDialog.jsx` → `useAskOperator`
  → `POST /operator-quotes`. It creates the ask, moves the enquiry to
  SOURCING and toasts "Request sent to …". No email exists anywhere.
- Receivables' row menu offers "Send Reminder" (compose, invoice context)
  only on a SENT invoice with a balance, and a separate "Mark Sent" on a
  DRAFT.
- Schedule (`modules/schedule/`) reads trip legs through `TripsService`.
  Its frontend keys sit under the trips namespace.

## Migration (one, hand-written, read before it ships)

On `email_messages`:
- `itineraryId` (nullable FK to itineraries, `SetNull`), stored on send.
- `tripRequestId` (nullable FK to trip_requests, `SetNull`) and
  `operatorQuoteId` (nullable FK to operator_quotes, `SetNull`), for item 1.
- `markedSent Json?`: what this email marked sent and what it was before
  (item 2). Null when it marked nothing.

On `TaskSystemKind`: add `EMAIL_FAILED`. On `EmailTemplateCategory`: add
`OPERATOR_REQUEST` (today: QUOTE_FOLLOW_UP, TRIP_CONFIRMATION, CLIENT_UPDATE,
EMPTY_LEG, PAYMENT, TRAVEL_AGENT, GENERAL); the template screens' category
labels and filters gain it.

Additive only. No `DROP`, no backfill needed (old rows have nothing to
fill). `EmailMessage` stays on the AGENTS.md exempt list; these columns are
written at send time and by the worker only, never edited by a person. Put
indexes on the three new FKs.

## 1. R1-04 — Ask an Operator sends a real email

- **Context:** add `tripRequestId` and `operatorQuoteId` to the send and
  preview DTOs (optional). Resolve the trip request through
  `TripRequestsService` in the caller's scope (404 → named 400, archived
  refused), the operator quote through `OperatorQuotesService`, and check
  both belong together and to the recipient operator: a request is emailed
  only to an operator, and the operator quote must be this operator's ask
  on this request. Read access is `OPERATOR_SOURCING · VIEW` for both.
- **Merge fields from the request:** add catalogue entries in
  `email.fields.ts` for what an operator needs to price it: route, origin,
  destination, departure date and time, return date, passenger count,
  aircraft category / suggested aircraft, luggage (bags and total lb, B4),
  and the request reference. Reuse existing field keys (`route`,
  `departure_date`, `passenger_count` …) where they mean the same thing,
  and fill them from the request when no trip is named, exactly as the
  quote does. **Luggage fields are operator-only:** filling one for a
  client recipient leaves it missing (named), never filled. Add a test.
- **Store** `tripRequestId` and `operatorQuoteId` on the email row, and put
  the email on the request's timeline as well as the operator's (the
  worker's `settle` subjects).
- **A starter template** in category `OPERATOR_REQUEST` (added in the
  migration): "Quote request —
  {route}", body asking the operator to price the trip with its facts.
  Seed it like the other starter templates, filter `deletedAt: null`, and
  name the configured company, never Tribeca (B5's seed pattern).
- **The flow** (keep `POST /operator-quotes` exactly as it is):
  1. "Send Request" creates the ask as today. Change its toast to
     "Ask recorded for <operator>" — it is not a sent email.
  2. Then open `ComposeEmailDialog` with
     `context={{ operatorId, tripRequestId, operatorQuoteId }}`,
     category `OPERATOR_REQUEST`, the starter template preselected.
  3. The broker can edit and send, or close it. Closing leaves the ask
     recorded and nothing emailed, and the dialog says so before it closes
     ("The ask is recorded. No email was sent.").
  - An operator with no email on file: the compose form already refuses
    with the API's message. Keep that, and do not block the ask itself.
  - Also offer "Email operator" on an existing ask (the sourcing board's
    row or detail sheet), same context, for a resend.
- **No PDF attachment** for an operator email unless a document is named
  (none is here).

## 2. R1-05 — A failed email takes "Sent" back, and says so

Move the marking **into the send**, so the server knows what an email
marked and can undo it:

- **`POST /emails` gains `markSent?: boolean`** (default false, so every
  existing caller is unchanged). When true **and** `willDeliver`, the
  service marks the named document sent **through its owning service**,
  in the same request, after the row is queued:
  - quote: the same thing its mark-sent route does today (status SENT,
    `sentAt`, the enquiry → QUOTED, the client stage via B3's rule). Find
    the method the route calls and call it; do not copy it.
  - itinerary: its mark-sent (`sentAt`, `sentById`).
  - invoice: DRAFT → SENT through `ReceivablesService` (its update rule).
    Already SENT: nothing to mark.
  - Only one document per email: the quote, else the invoice, else the
    itinerary (an itinerary named by `tripId` alone is not marked).
  - When `willDeliver` is false, mark nothing (LOGGED reaches no one).
  - Record in `markedSent` what was marked and **the state before**, e.g.
    `{ kind: 'QUOTE', id, before: { status, sentAt } }`. Need the caller's
    permission to mark: the same action the mark-sent route requires
    (check with `canDo`; refuse the whole send with 403 before queueing if
    `markSent` is asked without it): `QUOTES · SEND`, `ITINERARIES · SEND`,
    and for an invoice `RECEIVABLES · CREATE` (the action its Mark Sent
    uses today; Receivables has no SEND action, and this batch adds none).
    Sending itself stays `EMAIL_TEMPLATES · SEND` on the route.
- **The screens pass `markSent: true`** instead of calling mark-sent in
  `onSent`: `QuoteStatusActionsCard.jsx`, `SendItineraryDialog.jsx`, and
  the new invoice email (item 3). The manual "Mark as Sent" buttons stay
  exactly as they are.
- **The worker reports the outcome without importing modules.** Add a
  small outcome hook in `core/mail` (for example an injection token
  `MAIL_OUTCOME_HANDLERS`, an array of `{ onFailed(emailMessageId) }`,
  `@Optional()`), called from `onFailed` after `settle`. `EmailsService`
  (or a small `EmailOutcomeService` in the email module) registers the
  handler. A handler error is logged and never rethrown: the email's own
  FAILED status must still be written.
- **On final failure**, the handler, for a row with `markedSent`:
  - **Undo only if nobody has moved it since:** the document is still in
    the state this email put it in (quote still SENT with the same
    `sentAt`; itinerary `sentAt` unchanged; invoice still SENT with **no
    payment recorded** since). Then restore `before` through the owning
    service, with an audit entry (`quote.send_undone` /
    `itinerary.send_undone` / `invoice.send_undone`, metadata: the email
    id and the mail server's reason). The actor is the system (null); the
    metadata names the email's sender.
  - **Do not** roll back the enquiry or client stage that marking the
    quote moved (they are facts about the sale, not the email). Say so in
    the task.
  - **Always** create a task, whether or not anything was undone:
    `systemKind: EMAIL_FAILED`, assigned to the sender, priority HIGH, due
    today, linked to the client and trip when the email has them, titled
    "Email to <name> was not delivered", with a description naming the
    subject, the reason, and what happened to the document ("Q-12 is back
    to Draft" or "Q-12 was changed since, so it was left as it is").
    Create it through `TasksService`, not raw Prisma. Once B7 ships this
    becomes a notification; leave a one-line comment saying so.
  - A failed email with no `markedSent` and no document still gets the
    task (the broker still needs to know). Ask an Operator emails included.
- **Do not** add a task for LOGGED (that is not a failure; the toast
  already says so).

## 3. R2-F3 — Email any invoice

- Receivables/Invoices row menu, mobile card and detail: **"Email
  Invoice"** on any live invoice that is DRAFT or SENT (not CANCELLED),
  for a person who holds `EMAIL_TEMPLATES · SEND` (what the reminder
  checks). It opens the compose form with `context={{ clientId, tripId
  (unless billed elsewhere, as the reminder does), invoiceId }}`, category
  `PAYMENT`, the PDF attached (the default), and `markSent: true` **only**
  for a DRAFT and only when the person also holds `RECEIVABLES · CREATE`
  (without it the email still goes; the invoice is not marked).
- A DRAFT invoice becomes SENT only through item 2's rule: when the email
  will be delivered. The toast already says "recorded, not delivered" for
  LOGGED; the invoice stays DRAFT then.
- Keep "Send Reminder" and "Mark Sent" as they are.
- A starter template for sending an invoice if none fits ("Invoice
  {invoice_id}"), seeded like the others.

## 4. R2-F2 — Receivables becomes Invoices

- **Label and route only.** Sidebar label "Invoices", page and tab titles,
  headings and empty states that say "receivable(s)" → "invoice(s)".
  New route `/dashboard/invoices`; `/dashboard/receivables` (and any
  `/dashboard/receivables/...` subpath) redirects to the same path under
  `/dashboard/invoices`, **keeping the query string**. Do the redirect in
  `next.config.mjs` `redirects()` (permanent: false) or `proxy.js`,
  whichever already handles routes; say which.
- The sidebar item sits in the Finance section (check where it is; move it
  only if it is not already there).
- **Do not rename** the permission module (`RECEIVABLES` stays on the wire,
  in stored permission sets and in `access.catalogue.ts` keys); only its
  display label becomes "Invoices". `proxy.js`'s module map and
  `tj_modules` must still route the new path under `RECEIVABLES`.
- Every in-app link to `/dashboard/receivables` moves to the new path
  (grep for it, including email merge links and notifications, if any).
- API routes stay `/receivables` (renaming them breaks Postman and every
  saved client). Say so in a comment where the frontend service calls it.

## 5. R2-F5 — Due dates on the Schedule calendar

- **New read:** `GET /schedule/due-dates?from=&to=` (staff only, like the
  rest of Schedule; a window of at most 92 days, 400 beyond). It returns
  two kinds, each **only** when the caller may see it:
  - `CLIENT_PAYMENT_DUE` from live invoices with a balance, status SENT,
    `dueDate` in the window — when the caller holds `RECEIVABLES · VIEW`;
    read through `ReceivablesService` under its own scope.
  - `PAY_OPERATOR` from live operator bills with a balance and `dueDate`
    in the window — when the caller holds `OPERATOR_PAYMENTS · VIEW`;
    read through `OperatorPaymentsService`.
  - A kind the caller may not see is **never read** (AGENTS.md: a view over
    several modules). Each row: kind, date, the document number, the
    client or operator name, the trip reference when there is one, the
    balance (neither module has a money permission of its own, so its
    VIEW is what shows money there), and the link target. Not paginated in pages of 10: a bounded window is the
    page, so return `{ success, data, meta }` with `meta` counting the
    rows (AGENTS.md says every list is paginated; a bounded window with a
    hard cap of 500 rows meets that — say so in the controller and refuse
    a window that would exceed it).
- **Frontend:** the week and month grids, and both mobile layouts, show
  due dates as all-day chips at the top of the day, two colours from
  `globals.css` tokens (add `--due-client` and `--due-operator` if none
  fit; never a raw hex), labelled "Client payment due" and "Pay
  operator". A chip links to the invoice or the bill. A toggle in the
  Schedule toolbar shows or hides due dates (in the URL, `local: true`).
  Query keys under the trips namespace (`["trips", "schedule",
  "due-dates", …]`) so payment writes refresh them: make sure recording a
  client payment or an operator payment invalidates them.
- Someone with neither permission sees no toggle and no chips.

## Tests (vitest)

- Ask an Operator context: request and operator quote must match the
  operator; luggage fields fill for an operator and stay missing for a
  client; archived request refused; a broker outside the request's scope
  gets the named 400.
- `markSent`: marks only when `willDeliver`; records `before`; refuses
  without the mark permission before anything is queued; one document per
  email.
- The failure handler: undoes a quote, an itinerary and a DRAFT→SENT
  invoice; leaves each alone when changed since (and for the invoice,
  when a payment exists); always creates the EMAIL_FAILED task with the
  right assignee, links and wording; a throwing handler does not stop the
  row becoming FAILED.
- The processor calls the hook only on the final attempt.
- Due dates: each kind absent without its permission (and not queried —
  assert the owner service was not called); the window limit; reach still
  filters (a broker sees only their invoices).
- Redirect: `/dashboard/receivables?status=SENT` lands on
  `/dashboard/invoices?status=SENT`.
- Every existing email, quote, itinerary, receivables and schedule test
  stays green.

## Postman (write the builders; do not run them)

Update the builders for every changed endpoint, with examples to be
captured later: `POST /emails` with `markSent` (200, and 403 without the
mark permission), with `tripRequestId` + `operatorQuoteId` (200 and the
mismatch 400); `GET /email-templates/fields` shows the new fields;
`GET /schedule/due-dates` (200 with both kinds, 200 with one kind for a
role lacking the other, 400 for a too-wide window). Folder teardowns
archive what they create. **Do not run builders or Newman.**

## Docs (same pass)

- `docs/MODULE_FEATURE_STATUS.md`: Email Templates, Operator Sourcing,
  Quotes, Itineraries, Receivables (now Invoices), Schedule, Tasks Board.
- `docs/MODULES.md` if module names or routes are listed there.
- `AGENTS.md`: the durable rules, and say which you added. At least:
  marking a document sent from an email goes through `markSent`, and a
  final failure undoes it only if unchanged and always tasks the sender;
  core mail reports outcomes through the hook and never imports a module;
  Receivables is labelled Invoices but `RECEIVABLES` stays the permission
  and API name.
- Do **not** edit `HANDOFF.md`, `docs/FEEDBACK_TRACKER.md`,
  `docs/DEVELOPER_TEST_CHECKLIST.md` or `docs/feedback-replies/`.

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

**Do not apply the migration** to any database, and do not run the seed.
Write the migration SQL by hand (or generate and then read it) and paste it
in the report. Check the changed screens at about 375px, 768px and 1440px,
and grep every changed file for AM/PM and `hour12`.

## Report

Write it to `docs/codex-reports/feedback-b06-emails-invoices.txt`, with a
short summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. The migration SQL in full.
4. Decisions left to you: the redirect location, and anything the brief did not cover.
5. Run output (counts).
6. Confirmation: nothing committed, migration not applied, no database or
   `.env` touched, builders and Newman not run (`git status`).
