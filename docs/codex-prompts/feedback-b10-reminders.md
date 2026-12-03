# Codex prompt — Feedback B10: reminders and alerts

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

The CRM tells people when something needs them — scope item #33, asked
for again by Ari (19 Nov, R2-N), and promised to him in the notification
list we are sending (`reply-to-ari.txt`, section 3). B7 built the
delivery (`NotificationsService.notify()`); B8 put the company email
switch on it. **Nothing fires a reminder yet.** The settings for each one
have existed since October with no reader — the Settings screen even says
"Saved now. Each alert starts once it is built".

| # | Item | Who is told |
|---|---|---|
| 0 | Clean-up: one email switch, not three (B8 left two dead columns) | — |
| 1 | **Follow-up due** — a client's next follow-up time is near | the client's broker |
| 2 | **Invoice coming due / due today / overdue** | the trip's broker and the administrators |
| 3 | **Operator bill coming due / due today / overdue** | everyone who may pay operator bills |
| 4 | **Quote about to expire** — a sent quote nears the end of its validity | the quote's broker |
| 5 | **Flight status changed** — a leg's status is updated in Flight Tracking | the trip's broker |

Plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan" → B10. Settings
map: `docs/MODULES.md` §26, the three Notifications rows. **One
migration.**

Read AGENTS.md in full first. The sections most in play: "An email's
record says what actually happened to it" (the notification bullets —
"Who is told is decided where the event happens", "It never throws: a
notice must not fail what caused it"), "A setting is read by the module it
governs", "Cross-module reads go through the owning module's service",
"A computed state is filtered by computing it, never by storing it",
"Every time is shown on a 24-hour clock", and "Never add a setting nothing
reads".

## What exists today (read it before changing it)

- `NotificationsService.notify(recipientIds, notice)` →
  `{ notified, emailed }`; writes the bell rows, then queues emails unless
  `notificationEmailsEnabled` is off. `administrators(exceptId)` returns
  every active Admin and Super Admin. `EYEBROWS` labels each kind.
- `company_settings` (`prisma/schema/settings.prisma`, "Notifications &
  automation"): `flightAlertsToBrokers`, `followUpReminders`,
  `paymentReminders`, `quoteExpiryReminders` (all default true),
  `quoteExpiryWarningHours` (4), `paymentReminderDays` (1),
  `followUpReminderMinutes` (0), and `companyTimeZone`. Screen:
  `components/settings/sections/NotificationsSection.jsx` with the option
  lists `FOLLOW_UP_REMINDER_OPTIONS`, `PAYMENT_REMINDER_OPTIONS`,
  `QUOTE_EXPIRY_WARNING_OPTIONS`.
- **Also there, and read by nothing:** `emailNotifications` and
  `inAppNotifications` (item 0).
- Dates: `Client.nextFollowUpAt` (timestamp), `Quote.validUntil` (`@db.Date`),
  `Invoice.dueDate` and `OperatorPayable.dueDate` (`@db.Date`). Quote status
  `DRAFT | SENT | VIEWED | APPROVED | REJECTED | EXPIRED`. Brokers:
  `Client.assignedBrokerId`, `Quote.assignedBrokerId`,
  `Trip.assignedBrokerId`.
- Money state: `common/money/settlement.ts` (`settlementState`, paid,
  overdue — the one rule every read uses); Receivables and Operator
  Payments each have `dueDates` for the Schedule (B6) — read how they
  select and scope, and follow it.
- Queue: the mail queue is BullMQ on the app's Redis
  (`core/mail/mail.queue.ts`, `mail.processor.ts`) — the pattern for a
  second queue.
- Flight status is written by `FlightTrackingService.update()`
  (`modules/flight-tracking/flight-tracking.service.ts`).

## Migration (one, hand-written, read before it ships)

1. `notifications.dedupeKey varchar(200) NULL` and a **plain** unique
   index on `("recipientId", "dedupeKey")` — not partial: Postgres treats
   NULLs as distinct, so every ordinary notice (key null) is unaffected,
   and AGENTS warns against partial unique indexes with upserts.
2. `NotificationKind` `ADD VALUE`: `FOLLOW_UP_DUE`, `INVOICE_DUE`,
   `INVOICE_OVERDUE`, `OPERATOR_BILL_DUE`, `OPERATOR_BILL_OVERDUE`,
   `QUOTE_EXPIRING`, `FLIGHT_STATUS`.
3. Item 0: `UPDATE company_settings SET "notificationEmailsEnabled" =
   "emailNotifications";` **then** `DROP COLUMN "emailNotifications"`,
   `DROP COLUMN "inAppNotifications"`, each with a comment saying why
   (AGENTS: a DROP is explained). Carrying the value across honours
   anyone who switched the old control off.

## 0. One email switch

B8 added `notificationEmailsEnabled` beside an existing, never-read
`emailNotifications`; `inAppNotifications` was never read either, and the
bell is not optional (AGENTS). Remove both old fields everywhere — schema,
`settings.dto.ts`, `settings.view.ts`, `SETTINGS_FIELDS`
(`lib/settings.js`), any fixture or seed — after the migration copies the
value. `notificationEmailsEnabled` stays the one switch.

## The reminder run (items 1–4)

**A new module, `modules/reminders/`.**

- **Schedule:** a BullMQ queue `reminders` with a repeatable job every
  **5 minutes** (`upsertJobScheduler`, a fixed scheduler id, so restarts
  and several API instances never create two schedules). The worker runs
  with **concurrency 1** and calls `RemindersService.run(now)`. A failed
  run is logged (counts and kind only) and retried by the next tick — it
  never throws into the app.
- **`run(now)`** reads the settings once (`settings.read()`), works out
  "today" in **`companyTimeZone`**, and runs each enabled reminder. Each
  step is wrapped so one failing kind does not stop the others.
- **Reads through the owning services** (AGENTS). Add a small,
  system-level method to each owner that returns only what the reminder
  needs (ids, reference/number, client display name, the broker id, the
  date, the computed state) — no `AuthenticatedUser`, no scope, because
  the job is the system, not a person. Name them for what they are:
  `ClientsService.followUpsDue(from, to)`,
  `ReceivablesService.remindable(today, daysAhead)`,
  `OperatorPaymentsService.remindable(today, daysAhead)`,
  `QuotesService.expiringBetween(from, to)`. Live rows only
  (`deletedAt: null`), and an archived trip's invoices and bills are
  excluded.
- **Never twice.** Every reminder notice carries a `dedupeKey`. Extend
  `notify()` with an optional `dedupeKey` in `Notice`: it inserts each
  recipient's row and **skips a recipient whose `(recipientId,
  dedupeKey)` already exists** (catch the unique violation per row, or
  `createMany({ skipDuplicates: true })` and then read back which rows are
  new — your call, say which). **Only newly inserted recipients get the
  email.** Without a key, `notify()` behaves exactly as today. Test both.
- **No catch-up flood.** A reminder whose moment passed more than **24
  hours** before `now` is not sent (first deploy, or the API was down for
  a day). Overdue is the exception, handled by its own cadence below.

### 1. Follow-up due (`followUpReminders`, `followUpReminderMinutes`)

- Window: clients whose `nextFollowUpAt` is in
  `[now − 24h, now + followUpReminderMinutes]`.
- To: `assignedBrokerId`; with no broker, the administrators.
- Title "Follow up with <client>", body the follow-up note if any (≤ 200
  chars) and the time on a 24-hour clock in the company time zone
  (`formatTime`/the merge-field formatter — never AM/PM), link
  `/dashboard/clients/<id>`.
- Key: `follow-up:<clientId>:<nextFollowUpAt ISO>` — rescheduling the
  follow-up is a new reminder.

### 2. Invoices (`paymentReminders`, `paymentReminderDays`)

Only invoices that are owed: not draft, not cancelled, balance > 0 (the
state from `settlementState`, not a stored column). Stages, by `dueDate`
against today in the company zone:

- **coming due** — `dueDate = today + paymentReminderDays` (skip when the
  setting is 0) → `INVOICE_DUE`, "INV-… for <client> is due on <date>";
- **due today** — `dueDate = today` → `INVOICE_DUE`, "… is due today";
- **overdue** — `dueDate < today` → `INVOICE_OVERDUE`, "… is overdue
  (due <date>)" on the **first** overdue day and then **every 7 days**
  while it stays unpaid.

To: the trip's `assignedBrokerId` plus `administrators()`, deduplicated.
No amounts in the title or body (a broker may lack Receivables · View
money). Link `/dashboard/invoices/<id>`. Key:
`invoice:<id>:<stage>:<dueDate>` (overdue: `…:overdue:<dueDate>:<week n>`).

### 3. Operator bills (`paymentReminders`, `paymentReminderDays`)

Same stages and cadence on operator bills that are owed →
`OPERATOR_BILL_DUE` / `OPERATOR_BILL_OVERDUE`, "Bill <number> to
<operator> …". To: **every active staff member who holds `OPERATOR_PAYMENTS
· PAY`** (`resolveAccess` + `canDo`, exactly as trip approvers are found
in `trips.service.ts`) — the people who can act on it, by permission, not
by role. Link to the bill. Key as for invoices with `bill:`.

### 4. Quote expiring (`quoteExpiryReminders`, `quoteExpiryWarningHours`)

- A quote **expires at the end of its `validUntil` day in the company
  time zone** (23:59:59.999 there). Only status `SENT` or `VIEWED`.
- Warn when `now ≥ expiry − quoteExpiryWarningHours` and `now < expiry`.
- To: `assignedBrokerId`; none → administrators. "Quote Q-<ref> for
  <client> expires <date> at 23:59". Link to the quote. Key:
  `quote-expiry:<id>:<validUntil>` (a new validity date is a new reminder).
- This only warns. **It does not change the quote's status** — whether a
  quote moves to EXPIRED is not this batch's decision; report how it moves
  today.

### 5. Flight status alert (`flightAlertsToBrokers`) — event-driven

Not in the scheduled run. In `FlightTrackingService.update()`, **after the
write commits** and only when `flightStatus` actually changed: notify the
trip's `assignedBrokerId` — **unless that broker made the change**, and
not when the setting is off or the trip has no broker. Kind
`FLIGHT_STATUS`, title "TJ-<ref> leg <n> <ORIG>–<DEST>: <status label>",
body the estimated arrival if set (24-hour), link to the trip. `notify()`
never throws, so the update never fails because of it. No dedupe key
(each change is its own event).

## Settings screen

`NotificationsSection.jsx`: delete "Saved now. Each alert starts once it
is built; until then none of these sends anything." Each switch's
description says what it does and to whom, e.g. "Payment reminders — tell
the broker and administrators when an invoice is coming due or overdue,
and whoever pays operator bills when a bill is". The timing selects stay;
`paymentReminderDays` must offer 0 = "Only on the due date". Check the
three option lists match what the server accepts (DTO bounds) and say
so.

`docs/MODULES.md` §26: the three Notifications rows → ✅ with their
readers (`RemindersService`, `FlightTrackingService.update`).

## Frontend

- `lib/notification.js`: labels (and icons if the bell uses them) for the
  seven new kinds.
- Nothing else is needed: the bell and `/dashboard/notifications` already
  list every kind. Check that a notice with a link opens it.

## Tests (vitest)

- The run's pure parts as pure functions with tests: the invoice/bill
  stage for (dueDate, today, daysAhead) including the 7-day overdue
  cadence and `daysAhead = 0`; the quote expiry moment in a non-UTC zone
  across a DST change; the follow-up window and the 24-hour catch-up cut.
- `notify()` with a `dedupeKey`: a second call writes nothing and emails
  nobody; a new recipient on the second call is notified once; without a
  key nothing changed.
- Each reminder: off in settings → nothing; recipients as specified
  (invoice broker + admins deduped; bill = PAY holders; no broker →
  administrators); draft, cancelled, paid, archived excluded.
- Flight alert: status unchanged → nothing; changed by someone else →
  the broker is notified; changed by the broker → nothing; setting off →
  nothing.
- Settings: the removed fields are refused by the DTO (strict) or absent
  from the view; `notificationEmailsEnabled` unchanged.

## Postman (write the builders; do not run them)

No new route. Settings builder: drop `emailNotifications` /
`inAppNotifications` from bodies and docs. Notifications folder: document
the new kinds in the list example's description. Do not run builders or
Newman.

## Docs (same pass)

- `AGENTS.md`, in the notification bullets: one line — "Reminders run
  every five minutes from `modules/reminders/` (BullMQ, one scheduler,
  concurrency 1); each carries a `dedupeKey` so it is sent once; nothing
  older than 24 hours is caught up; overdue repeats weekly."
- `docs/MODULES.md` §26 and `docs/MODULE_FEATURE_STATUS.md` (Notifications,
  Clients, Invoices, Operator Payments, Quotes, Flight Tracking, Settings).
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

Grep before calling it done: `emailNotifications` and `inAppNotifications`
(only the migration may mention them), and `AM`/`PM`/`hour12`/`toLocale…(undefined`
in anything you touched.

## Report

Write it to `docs/codex-reports/feedback-b10-reminders.txt`, with a short
summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. The migration SQL in full.
4. How dedupe is done in `notify()`, and how the scheduler avoids double
   runs.
5. How a quote reaches EXPIRED today (unchanged by this batch).
6. Decisions left to you, and anything the brief did not cover.
7. Run output (counts).
8. Confirmation: nothing committed, migration not applied, no database or
   `.env` touched, builders and Newman not run (`git status`).
