# Developer test checklist — feedback batches

Batches are marked done once Claude has reviewed the code and every check
(typecheck, lint, tests, build) is green (developer's rule, 27 Nov 2026).
The developer tests on screen later, from this list. Anything that fails
is logged under the batch and fixed then — the batch is not reopened in
the tracker unless the fix is large.

Tick a line when it passes; write what you saw under it when it does not.

**Before testing:** restart the API and the frontend. Note any migration a
batch lists and run `npm run db:deploy` first.

---

## B1 — Money and Settings (27 Nov 2026) · no migration

- [ ] **Settings reach the forms.** As admin, put recognisable text in
  Settings › Defaults › quote terms. Sign in as a **broker**, open New
  Quote: validity, the FET switch and the terms are already filled in.
- [ ] **FET follows Settings.** Change the default FET to 5%. A new quote
  shows 5%; an existing quote keeps its own rate. (Put it back to 7.5%.)
- [ ] **Price from cost.** New quote, operator cost $10,000, base price
  blank → saves at $11,500 (15% default markup).
- [ ] **Deposit cap.** A deposit above the total is refused, naming the
  maximum. Editing a quote so its price drops below its deposit is refused.
- [ ] **Estimate → quote.** Instant Estimate, pick a size but no price,
  "Start a quote": operator cost = the estimate, base = cost + markup,
  profit is not $0.
- [ ] **Not yet invoiced.** A trip invoiced at 50%: Reports and the
  Dashboard show "Not yet invoiced" beside Outstanding AR, including that
  half.
- [ ] **Empty legs.** The "With live matches" tile agrees with the match
  counts on the cards.
- [ ] **Leads and clients.** As a broker, Add Lead and Add Client open with
  the default stage and a follow-up date. Clear the follow-up and save: the
  server fills it from the interval.
- [ ] **New trip.** "FET applies (x%)" shows the Settings rate, not 7.5%.

Issues found:

- none yet

**B1 Postman verified (27 Nov 2026):** all six builders captured on the
isolated 4100 API: Quotes 49, Trips 34, Reports 19, Dashboard 24, Empty
Legs 18, Settings 27 examples (171 recaptured; collection total 840 across
338 request entries). Both full Newman runs passed without reseeding
between them: 471 requests, 341 assertions, 0 failures each. Label audit:
840 examples, 0 mislabelled. Each rebuilt folder also passed standalone
twice. The 4100 API was stopped and its process killed. Reports' stale fixture and unsupported-format
probes were corrected in its builder; no API code changed. Setup required
clearing `empty_legs` on the copy before seeding because the seed omits its
cleanup; the seed itself was not changed.

## B2 — Small fixes (27 Nov 2026) · no migration

- [ ] **Requirements stay internal.** New quote from a trip request with
  requirements: they land in Internal notes, not Terms. Preview says "QUOTE".
- [ ] **Same airport refused.** Add Lead, a trip request and a quote with
  KTEB → KTEB: refused with "Departure and arrival can't be the same airport".
- [ ] **Sign-in page** shows no 240+ / $18M / 96%.
- [ ] **Book Trip** in the quote list's row menu (and the mobile card) on an
  approved quote with no booking; it opens the same booking flow.
- [ ] **Timeline words.** Edit a client's phone and email: the timeline reads
  "updated phone and email". Record a payment on that client's invoice: it
  shows on the client's timeline. (Older payments are not back-filled.)
- [ ] **Coordinates.** Airport latitude 100 → "Latitude must be between -90
  and 90".
- [ ] **Lead stages** are the same list in Add Client and Add Lead.
- [ ] **Passenger Names** (trip checklist) opens the passengers card in edit
  mode with a brief highlight; add, edit, remove, save; Cancel asks before
  losing changes.
- [ ] **Ask AI** is in the top bar beside the bell at phone, tablet and
  desktop widths; no floating button.
- [ ] **Avinode** link on the trip contract card goes to avinode.com.

Issues found:

- none yet

**B2 Postman verified (27 Nov 2026):** all three builders ran on the
isolated 4100 API and refreshed `tribeca_postman`: Airports 36, Trip
Requests 25, Quotes 50 examples (111 written; collection total 844 across
338 request entries). Captures include both coordinate range messages and
the trip request and quote `400 · Same airport` refusals. Both full Newman
runs passed without reseeding between them: 471 requests, 341 assertions,
0 failures each. Each rebuilt folder also passed standalone twice. Label
audit: 844 examples, 0 mislabelled. No builder fixes or product code changes
were needed. The copy seeded successfully with the B2 `empty_legs` cleanup;
no manual clearing was needed. The 4100 API and its launcher were stopped
and their processes killed.

## B3 — Workflow rules (27 Nov 2026) · one migration

Migration `20261127120000_feedback_b3` was applied to dev by Claude earlier.
This run refreshed `tribeca_postman` and ran `db:deploy` against the copy only;
B3 was already present in the snapshot, with no pending migrations.

Checked boxes mean the **API portion passed (API walk, 27 Nov)**. The API
walk is complete, including re-verification of Claude's first-leg landing
fix. Screen behavior remains **screen — not walked**.

- [x] **Mark Paid.** PAID without method → 400; date, method and trimmed
  reference save → 200. The form, Review Payment and confirmation are
  **screen — not walked**. (API walk, 27 Nov)
- [x] **Old paid commissions still edit.** A disposable pre-B3 fixture
  (PAID, method null, earlier paidAt) accepts a notes-only PATCH (200) and
  preserves PAID / null method. Fixture SQL targeted the copy and that probe
  only. The edit dialog/confirmation is **screen — not walked**.
  (API walk, 27 Nov)
- [x] **Agent portal data.** Agent commission read and list → 200 with date,
  method and reference, without desk notes or broker data. Portal rendering
  is **screen — not walked**. (API walk, 27 Nov)
- [x] **Earned on completion.** Status action COMPLETED
  passes (200), earning PENDING while PAID/CANCELLED statuses, payment fields
  and update timestamps stay unchanged; reopening preserves EARNED.
  Fresh two-leg probe: first landing (200) leaves the trip IN_FLIGHT and its
  commission PENDING while leg 2 is null; last landing (200) completes it
  with reason all_flights_landed and earns it once (one commission.earned
  audit row). PAID/CANCELLED statuses, payment fields and updatedAt are
  unchanged after both landings. (API walk, 27 Nov)
- [x] **Confirm needs operator + time.** API refuses confirmation (400),
  naming both “tick Operator confirmed” and “add a departure time”; filling
  them permits confirmation (200). Disabled button and page hint are
  **screen — not walked**. (API walk, 27 Nov)
- [x] **Complete warns.** Admin open-items → 200 with
  operatorBalance 7000 / uninvoiced 10000. Broker without the two money-view
  modules → 200 with both warning flags and null amounts. Completion with
  open money succeeds (200). An absent operator bill warns with null balance.
  Fully paid operator bill and fully invoiced trip: both warning flags false,
  admin amounts zero, broker amounts null; completion succeeds (200).
  Complete Anyway dialog, warning layout and hidden amounts are **screen —
  not walked**. (API walk, 27 Nov)
- [x] **Client lifecycle.** Send quote: NEW → QUOTED with client.stage_changed
  / via quote_sent. Book: ACTIVE / WON, via booking and trip reference.
  Sending another quote preserves WON and the stage-event count (reads/actions
  200; booking 201). (API walk, 27 Nov)
- [x] **Latest trip strip.** Client detail → 200 with latestTrip null when
  there are no trips. After booking, latestTrip returns route airports,
  status, operator name, aircraft tail/model, leg departure date/time and
  estimatedArrival; basePrice, operatorCost and grossProfit are absent.
  A broker skips a newer trip outside their reach and receives the newest
  visible trip, or null when none is visible (200; hidden trip itself 404).
  Layout, “No trips yet” and 24-hour rendering are **screen — not walked**.
  (API walk, 27 Nov)
- [ ] **Edit financials.** Approver's pending-trip banner opens the edit form
  scrolled to Financials — **screen — not walked**.
- [x] **Lead source Other.** Missing description on create or switch to OTHER
  → 400; description trims and persists; changing source clears it to null
  (201 / 200). Add Client/Add Lead controls and display are **screen — not
  walked**. (API walk, 27 Nov)
- [x] **OA required.** true / false / null persist and read back (201 / 200);
  create null → 400. Form/Overview Yes / No / Not set display is **screen —
  not walked**. (API walk, 27 Nov)

Issues found:

- **27 Nov — new product bug, API walk stopped.** On two-leg probe **TJ-90**,
  `PATCH /flight-tracking/:firstLegId` IN_FLIGHT → 200, then LANDED → 200,
  completes the trip and makes its PENDING commission EARNED while leg 2
  still has flightStatus null. Read-only copy queries and the audit trail
  confirm first leg LANDED / ETA 16:45, second leg null, trip COMPLETED,
  `reason: all_flights_landed`, and commission.earned. The unlanded count in
  `TripsService.updateFlight()` uses `flightStatus: { not: LANDED }`, which
  excludes SQL NULL, so an unreported leg is not counted. **No product code
  was changed or fixed.** All probes archived; the 4100 process killed.
  **Fixed (Claude, 27 Nov):** the count now includes `flightStatus: null`
  legs (an explicit `OR`); a test pins the query. Read-only on dev: the old
  filter counted 3 not-landed legs, the new one 19 (16 unreported). The bug
  predates B3 (Flight Tracking #14 auto-completed early too); B3 made it
  earn commissions.
  **Re-verified (API walk, 27 Nov):** fresh probe TJ-23 stays IN_FLIGHT /
  PENDING after leg 1, then COMPLETED / EARNED after leg 2, with one earned
  event. PAID/CANCELLED payment fields and timestamps remain unchanged.
- **Previous blocker resolved:** Claude's estimatedArrival select fix is in
  the temporary build; valid client detail reads now return 200, including
  latestTrip null for a client without trips.
- **Builder correction:** removed request 09's obsolete Clients cleanup
  script, which archived/cleared the probe before B3's final teardown. The
  final teardown now has its own captured 204. Both standalone runs pass;
  no status label was relaxed.
- **Copy preparation:** inherited WhatsApp settings needed clearing to match
  the collection's fixture. An immediate full repeat hit the configured
  email-code quota; let its window expire naturally, then reran successfully.
  No limits or counters changed. The copied broker held money-view grants;
  temporarily removed those two modules for the no-view test, then restored
  its exact raw permissions and update stamps on the copy.

**B3 Postman result, 27 Nov:** all four builders completed: Commissions
**21**, Trips **38**, Clients **26**, Operators **29** examples (**114** in
these folders). Final collection: **341 request entries / 852 examples**.
Both successful full Newman runs: **473 requests / 344 assertions / 0 failures**
each, without reseeding between runs. Each rebuilt folder passed standalone
twice: Clients 12 requests / 5 assertions, Operators 11 / 10, Trips 33 / 15,
Commissions 23 / 12 per run; all zero failures. Label audit: **0 mislabelled**,
0 missing status labels across 852 examples. The initial API walk stopped
under the product-bug rule above; the walk-finish run below completed it.
All **28** probe rows from both initial walk attempts were archived (204).
Port 4000 retained its original PID; dev was not written.
Report: `docs/codex-reports/feedback-b03-postman.txt`.

**Walk finish result, 27 Nov:** API walk complete; only the developer's screen
checks remain. Refreshed tribeca_postman, ran copy-only db:deploy (no pending
migrations), and compiled the current tree into a new temporary 4100 API.
First-/last-leg completion, commission preservation, fully settled completion
and latestTrip fields/reach all passed. Flight Tracking passed standalone
twice (**13 requests / 8 assertions / 0 failures** each); Trips twice
(**33 / 15 / 0** each); full collection once (**473 / 344 / 0**). No builders
ran; read-only label audit: **852 examples / 0 mislabelled / 0 missing labels**.
All **15** new walk probes archived/withdrawn; copied broker permissions and
update stamps restored exactly. No product changes; 4100 stopped; dev and
4000 untouched. All screen checks above remain **screen — not walked**.

## B4 — Trip data (29 Nov 2026) · one migration

Migration `20261128120000_feedback_b4` (six nullable columns) applied to this
Mac's dev database by Claude on 29 Nov, together with the seven earlier
migrations it was missing; backup at
`~/Desktop/works/Tribeca-Jets-Handoff/db/tribeca_jets_2026-11-29_before_b4_migrations.dump`.
API portion verified on the Postman copy (nine write checks, all passed);
the boxes below are the **screen** checks, not yet walked.

- [ ] **Quote photos.** New Quote: an Exterior and an Interior photo field,
  each offering the photo library and the chosen aircraft's photos. Both
  show in the preview, on the saved quote and on its PDF. A quote with no
  interior photo shows the aircraft's.
- [ ] **Photos reach the itinerary.** Book that quote, build its itinerary:
  the preview shows the quote's photos; an itinerary photo you upload
  replaces them; removing it brings the quote's back.
- [ ] **Passenger weight.** On a trip, give a passenger 180 lb: the card
  shows "180 lb". Clear it and save: the line disappears (never "0 lb").
- [ ] **Luggage.** New Trip: a Luggage card under Passengers. 0 bags and
  120 lb save; the trip page shows "0 bags · 120 lb". 101 bags is refused.
  The same two fields sit beside Passengers on a trip request.
- [ ] **Not on the client's documents.** The client quote PDF, itinerary PDF
  and client portal show no weight and no luggage.
- [ ] **Convert to Trip.** On an open trip request (row menu, mobile card,
  detail): Convert to Trip opens New Trip with client, broker, route, date,
  passenger count and luggage filled in. Save: the request shows
  "Converted to TJ-…" and no longer offers Convert. A lost, converted or
  archived request offers no Convert.
- [ ] **Saved passengers.** On a client with past trips, New Trip → "Add from
  past trips": the list shows name, date of birth, the passport's last four
  and the last trip. Picking one fills the empty first row (the passenger
  count does not go up) with name, date of birth, weight and the full
  passport, all editable.

## B5 — Email and document design (29 Nov 2026) · no migration

Reviewed by Claude; 1,265 backend tests, both lints and the frontend build
pass; sample emails and PDFs rendered and read. Postman: `30 · Settings`
captures `?format=png` on the logo; the full collection is green twice on
the copy. The boxes below are the **screen and inbox** checks, not yet walked.

- [ ] **Emails.** Send yourself a two-factor code, a password reset and a
  composed email (with a mail server configured): one design, the
  logo-on-dark in the header at its own proportions (a square logo stays
  square), the company contact block in the footer. Check Gmail, Outlook
  and Apple Mail, and on a phone.
- [ ] **Contact block switch.** Turn "Show company contact block" off in
  Settings: the email footer and every PDF drop the whole block.
- [ ] **WebP logo.** Upload a WebP (or AVIF) logo: it shows in emails and
  on every PDF (it used to drop out of PDFs).
- [ ] **Quote PDF.** A standard quote: the price breakdown and "Total
  Charter Investment" sit together; every page says "Page x of y".
- [ ] **Itinerary and invoice PDFs.** Same design; a 40-passenger manifest
  repeats its column headings on each page.
- [ ] **Previews match.** The quote form's preview and the itinerary preview
  look like their PDFs.
- [ ] **No "Tribeca".** With another company name in Settings, nothing in an
  email or PDF says Tribeca, including the PDF's document properties.

## B6 — Emails that tell the truth, and invoices (29 Nov 2026) · two migrations

Migrations `20261129120000_feedback_b6` (email links, `markedSent`, two enum
values) and `20261129120100_feedback_b6_starter_templates` (the "Operator
Quote Request" and "Invoice" templates) are applied to the Postman copy and,
since 29 Nov, to this Mac's dev database (backup taken first). The API was live-checked on that
copy against a local Mailpit, including real 550 refusals (25 checks), and
Postman is green. The boxes below are the **screen** checks, not yet walked;
the ones about delivery need a mail server configured (Mailpit is enough).

- [ ] **Ask an Operator.** Operator Sourcing → a request → Request Operator
  Quote → pick an operator → Send Request. The toast says "Ask recorded for
  …", then the email form opens to the operator with "Operator Quote Request"
  filled in: reference, route, date, passengers, aircraft and luggage.
  Send it: it is in the sent log and on the request's timeline. Open it
  again and press Cancel: "The ask is recorded. No email was sent."
- [ ] **Email operator again.** The request's detail sheet: each ask offers
  "Email operator".
- [ ] **Quote marked sent by the email.** A draft quote → email it: with a
  mail server it is Sent at once; with none it stays Draft and the toast
  says "Recorded, not delivered".
- [ ] **A failed email takes it back.** Make the mail server refuse (Mailpit
  chaos, or a bad recipient domain your server rejects): the quote returns to
  Draft, and you get a High task "Email to … was not delivered" saying so.
  Same for an itinerary and a draft invoice.
- [ ] **Invoices.** The sidebar says Invoices; the old Receivables link (and
  a bookmarked `/dashboard/receivables?…`) lands on the same view. "Add
  Invoice" in the toolbar.
- [ ] **Email Invoice.** A draft invoice's row menu, mobile card and detail
  sheet offer "Email Invoice"; the PDF is attached; it becomes Sent only
  when delivered. A sent invoice can be emailed again and stays Sent.
- [ ] **Due dates on the Schedule.** A sent invoice with a balance and an
  operator bill with a balance show on their due days in day, week and month
  views (green: client payment due; amber: pay operator) and on mobile.
  A chip opens the invoice or the bill. "Hide Due Dates" hides them. A
  broker sees only their own clients' invoices; someone without Invoices
  or Operator Payments sees neither the chips nor the button.
- [ ] **Widths.** The Schedule views and the email dialogs at about 375px,
  768px and 1440px, with no horizontal scroll (not checked in a browser).

## B7 — Notifications (29 Nov 2026) · one migration

Migration `20261129140000_feedback_b7_notifications` (the `notifications`
table) is applied to the Postman copy and, since 29 Nov, to this Mac's
dev database (backup taken first).
The API was live-checked on that copy with SMTP to a local Mailpit
(21 checks), and Postman is green. The boxes below are the **screen**
checks — **deferred to the developer, to walk later** (29 Nov), like
B4–B6's.

- [ ] **A broker books.** Sign in as a broker and book a trip (New Trip, or
  Book Trip on a quote). As an Admin or Super Admin, the bell shows a red
  number; the Notifications tab lists "TJ-… booked for …", "Booked by …
  Waiting for approval." Clicking it opens the trip and it is no longer
  unread. The broker's own bell shows nothing for it.
- [ ] **One email, not two.** With a mail server configured, each approver
  gets the "approval required" email only, not a second "booked" one; an
  Admin's own booking emails the other administrators "TJ-… booked".
- [ ] **Mark all read** in the bell and on `/dashboard/notifications`;
  the number goes away. "View all notifications" opens the full list;
  All / Unread tabs, page size and pages are in the URL.
- [ ] **Tasks due** is the bell's second tab and works as before ("View
  all", "Open My Tasks", "Tasks Board"); the badge counts both.
- [ ] **A failed email** (Mailpit chaos or a refusing domain): the sender
  gets an "Email to … was not delivered" notification linking to the email
  in the sent log — no task.
- [ ] **Widths.** The bell and the notifications page at about 375px, 768px
  and 1440px (not checked in a browser).


## B8 — Quick fixes from Ari's answers (3 Dec 2026) · one migration

Built by Codex, reviewed by Claude (3 Dec). Migration
`20261203090000_b08_quick_fixes` was test-applied to a throwaway copy of
the dev database: it applies cleanly, Prisma's schema diff is empty, and
both airports' FBO text became directory entries set as their defaults.
**Not yet applied to the dev database or the Postman copy; Postman not
captured or run** (waiting on the developer's go). Screen checks:

- [ ] **Add Referral.** Referrals page → Add Referral (as Admin): pick a
  referral agent, fill the client, save. It is first in the table. As a
  broker without Referrals · Create, the button is not there.
- [ ] **Portal Resources** shows its one-line explanation under the header.
- [ ] **Referred by.** Add Client with source Referral: "Person in the CRM"
  lists agents and brokers; "Type a name" takes text. Save, reopen: it is
  kept, and the client sidebar shows "Referred by". Change the source to
  Direct and save: the referrer is gone. Same on Add Lead.
- [ ] **Contract** is in the document category list (vault and operator
  documents), right after Charter Agreement.
- [ ] **Instant Estimate.** Minimum hours default None. Per leg / Per day /
  Per trip change the billed hours; the hours box prefills from the rate
  table and can be changed; Per day asks for days. Create Quote still
  carries the estimate.
- [ ] **FBOs on an airport.** Airports → open one → FBOs: add one with
  address, phone, email; edit; Make default; archive and restore. The
  table's Default FBO column shows it.
- [ ] **Itinerary builder.** Build an itinerary on a multi-leg trip: each
  leg shows airports and a departure and arrival FBO picker; "Add FBO"
  from the picker works. Change an airport and an FBO, save: the trip page
  shows the change too. The preview and PDF show each leg's FBO name,
  address and contact; a leg with none shows the airport's default.
- [ ] **Without Trips · Edit** (an Assistant with Itineraries edit only):
  the leg pickers and departure time are read-only and saving still works.
- [ ] **Email switch.** Settings → Notifications → turn email copies off.
  Book a trip as a broker: admins get the bell notice and no email. Turn
  it back on: emails resume. Approval requested / approved / declined and
  trip assigned now appear in the bell as well as by email.
- [ ] **Widths.** The FBO section, the builder's leg rows and the estimate
  controls at about 375px, 768px and 1440px (not checked in a browser).

## B9 — Invitations by link, admin password resets (3 Dec 2026) · one migration

Built by Codex, reviewed by Claude (3 Dec). Migration
`20261203100000_b09_invitations` test-applied, together with B8's, to a
throwaway copy of the dev database: clean, empty schema diff. **Not yet
applied to the dev database or the Postman copy; Postman not run.**
Use `example.com` addresses for probes — with SMTP configured the dev API
sends real email.

- [ ] **Invite.** Users & Roles → Invite: there is no password field.
  The invitee's email has a "Set your password" button. The link opens
  /set-password ("Welcome, <name>"); set a password; sign in with it. The
  row is now Active.
- [ ] **Link used twice / old link.** Open the same link again: "This
  link has expired or was already used". Resend the invitation on a
  pending row: the first email's link no longer works, the new one does.
- [ ] **Send password reset** (as Super Admin, on an active user): they
  get a "Set a new password" email; using it signs them out on every
  device; the new password works.
- [ ] **Require password change:** the user is signed out at once; at the
  next sign-in they land on /change-password and can't open anything else
  until they change it; then they land on their home. The row shows "Must
  change password" until then.
- [ ] **Permissions.** As an Admin without "Reset passwords", the two reset
  actions are not on the row menu. Give it in Users & Roles → permissions:
  they appear. Nobody sees them on their own row; an Admin never sees them
  on a Super Admin's row.
- [ ] **Widths.** /set-password and /change-password at about 375px,
  768px and 1440px (not checked in a browser).

## B10 — Reminders and alerts (3 Dec 2026) · one migration

Built by Codex, reviewed by Claude (3 Dec; Claude changed the dedupe to
read existing holders first, so the five-minute run does not print a
Prisma error line per reminder). Migrations B8–B10 test-applied together
to a throwaway copy: clean, empty schema diff, the email switch's value
carried across. **Not yet applied to the dev database or the Postman copy.**
Reminders run every five minutes, so allow up to five minutes per check.

- [ ] **Settings → Notifications** no longer says "until then none of
  these sends anything"; there is one email switch, not three.
- [ ] **Follow-up.** Give a client a follow-up 10 minutes ahead, with the
  follow-up reminder timing at 15 minutes: their broker's bell shows
  "Follow up with <client>" with the time on a 24-hour clock. It does not
  arrive twice.
- [ ] **Invoice.** An unpaid, sent invoice due tomorrow (reminder days =
  1): the trip's broker and the admins are told once. Due yesterday:
  "is overdue". Paid or draft invoices: nothing.
- [ ] **Operator bill.** An open bill due tomorrow: whoever holds Operator
  Payments · Pay is told; a broker without it is not.
- [ ] **Quote.** A sent quote valid until today, warning 24 hours: its
  broker is told "expires … at 23:59". The quote's status does not change.
- [ ] **Flight.** As an admin, change a leg's status in Flight Tracking:
  the trip's broker is told at once. Change it as that broker: no notice.
- [ ] **Switches.** Turn one reminder off: it stops. Turn the email
  switch off: bell only.

## B11 — Invoices without a trip, credit before FET (3 Dec 2026) · one migration

Built by Codex, which hit its usage limit during its final checks (no
Codex report was written); review and finish by Claude (3 Dec). Migrations
B8–B11 test-applied together to a throwaway copy: clean, empty schema
diff. **Not yet applied to the dev database or the Postman copy.**

- [ ] **Invoice without a trip.** Invoices → New → "No trip": pick a
  client, type "Catering 12 Dec", $1,000, tick Charge FET. Saved: FET
  $75.00 (at the Settings rate), total $1,075.00. Without a description
  or client it refuses, naming the field.
- [ ] **Rate copied once.** Change the FET rate in Settings; the invoice
  above keeps 7.5%. Edit its amount to $2,000: FET becomes $150.00.
- [ ] **Lists.** The invoice shows its description where a trip would be;
  "No trip" in the filter finds it; a broker sees it only if they can see
  that client.
- [ ] **Reports** show "Other invoiced (no trip)" once it is sent, by issue
  date; trip revenue does not change.
- [ ] **Credit before FET.** A client with $5,000 credit; a trip at
  $20,000 base with FET on. Client → Credit → apply $5,000 to that trip,
  "Reduce the taxable amount" ticked. The trip's financials show credit
  −$5,000 (before FET), FET on $15,000 = $1,125, amount due $16,125.
  Profit is unchanged.
- [ ] **After FET.** Edit the credit and untick: FET goes back to $1,500,
  amount due $16,500.
- [ ] **Limits.** Applying more than the charter price before FET is
  refused. Invoicing the trip is capped at the amount due, and the message
  mentions the credit. Withdraw the credit and restore it: the same
  limits apply.
- [ ] **No payment.** The credit does not appear as a payment on any
  invoice or in Transactions' cash, and starts no reminder.

## B12a — FET Accounting core and the Accountant (3 Dec 2026) · one migration

Built by Codex; review and fixes by Claude (3 Dec): the migration was
missing the three FET reminder kinds; "Apply FET by default" removed from
Settings (and its column dropped) because the itinerary now decides; the
FET screen rebuilt on the shared stat tiles, tabs, toolbar and table/card
pattern; the Accountant's My Account photo control hidden. Migrations
B8–B12a test-applied together to a throwaway copy: clean, empty schema
diff. **Not yet applied to the dev database or the Postman copy.** The dev
data had no FET payments, so allocation is checked by unit tests only —
the steps below are the first run on real records.

- [ ] **FET mode from the itinerary.** New quote KTEB → KMIA: FET shows
  "Added". Change the destination to EGLL: it becomes "Not applicable".
  As a broker, try to force "Added" on the EGLL quote: refused, naming
  FET · Edit. As an admin it saves, and moving the route back keeps the
  override with a notice.
- [ ] **FET included.** A domestic quote at $10,750, mode "Included" (a
  broker may choose this): FET $750.00, total $10,750.00, revenue
  $10,000.00. The PDF reads "Includes Federal Excise Tax (7.5%): $750.00".
- [ ] **Settings.** Settings › Defaults no longer offers "Apply FET by
  default". Settings › Notifications shows FET due days (14), warning
  days (3) and the FET reminders switch.
- [ ] **Entries per payment.** Invoice $10,000 + $750 FET. Record $5,375:
  FET Accounting shows one entry, FET $375.00, due 14 days after the
  payment date. Record the second $5,375: second entry $375.00.
- [ ] **Follows the payment until reported.** Edit the first payment's
  date: the entry's dates move. Withdraw it: the entry moves to Archived;
  restore it: it comes back.
- [ ] **Frozen once reported.** Open an entry → Mark reported (with a
  note). Now change that payment's amount on the invoice: the entry keeps
  its figures and shows a "[Payment sync]" correction instead.
- [ ] **Paid to IRS.** Tick two entries → Mark Paid to IRS, enter a
  slightly different amount: the toast says how much more or less than
  the entries' FET. IRS Payments tab: the payment, its difference; Undo
  unlinks the entries, Undone → Restore relinks them.
- [ ] **Totals.** The tiles show the newest month; "By Quarter" switches;
  earlier periods are listed below. Exempt entries count nowhere.
- [ ] **Accountant.** Invite an Accountant. Signing in lands on FET
  Accounting; the sidebar shows only that. Entries show trip, airports,
  dates and amounts, and no client or broker name or filter. Typing
  /dashboard/clients goes back to FET Accounting. My Account has no photo
  upload. (The API refuses every other module with a 403.)
- [ ] **Brokers and assistants** see no FET Accounting in the sidebar and
  get the no-access page on its URL.
- [ ] **Reminders.** With an entry due in 3 days, today, and overdue, the
  bell shows one notice per stage ("1 FET entry due today"), each linking
  to the filtered list. Turning FET reminders off stops them.
- [ ] **Referred clients.** Referrals → Referred clients lists clients
  whose source is Referral with a referrer; an agent's page lists theirs.

## B12b — FET reports and Send to Accountant (3 Dec 2026) · one migration

Built by Codex on the trimmed brief; review by Claude (3 Dec): broken
"·" characters on the report screen and in an error message fixed, "?"
placeholders replaced with "—", the rate shown as 7.5%, PDF totals
formatted as money. B8–B12b test-applied together to a throwaway copy:
clean, empty schema diff. **Not yet applied to the dev database or the
Postman copy.** Needs a mail server (or the log driver) for the send
steps; with the log driver nothing is marked reported, by design.

- [ ] **Settings › Accountant.** Enter a name, an email, one CC, and
  leave subject and body blank. Saved and shown again on reload.
- [ ] **Generate.** FET Accounting → tick two entries → Generate report →
  Selected entries. The report opens: number FET-2026-0001, the two
  lines with trip, invoice, route and dates, totals. No client name
  anywhere — on screen, in the PDF, the Excel or the CSV.
- [ ] **Periods.** Generate by month (the default is last full month),
  quarter, a date range, and All outstanding. A period with nothing
  unreported says so instead of making an empty report.
- [ ] **Downloads.** PDF opens in the shared design with page numbers;
  Excel keeps money as numbers; CSV opens cleanly.
- [ ] **Frozen.** After generating, correct one of its entries: the report
  still shows the old figures.
- [ ] **Send.** Send to accountant: the compose form opens with the
  accountant and the CC filled, the starter subject and body, the PDF
  attached. Send. With a mail server: the entries become "Sent to
  Accountant" and the report shows "First accepted …". With the log
  driver: the email says not delivered and nothing is marked.
- [ ] **Resend.** Resend the same report: a second line in its send
  history; the entries' reported date does not change.
- [ ] **Archive.** An unsent report can be archived and restored; a sent
  one refuses.
- [ ] **Permissions.** An admin without FET · Send sees no Send button,
  and the API refuses with 403. An Accountant with Send can send a FET
  report and cannot email anything else.
- [ ] **No auto-send.** Nothing is sent without someone pressing Send.

## B13 — Expenses & Receipts (3 Dec 2026) · one migration

Built by Codex, which hit its usage limit as its final checks started;
review, checks and fixes by Claude (3 Dec). Fixed: receipts could not be
attached at all (the dialog stored the upload object, not its URL); an
edit that re-sent a receipt uploaded by someone else was refused;
categories showed as CATERING on exports and the Reports PDF; the trip
card repeated trip / client / broker columns. **Also fixed: the API had
not been able to start since B11** (an import cycle between Trips, Client
Credits and Clients). B8–B13 test-applied on a throwaway copy (empty
schema diff), the API started on it, and the flow below was run there:
profit 9,000 → 8,500 with a $500 expense included and back when excluded;
a 10% commission's estimate 450 → 400 → 450; the receipt's bytes
returned exactly; Reports' category block in CSV and PDF; a broker
refused include / exclude (403); a referral agent refused the list (403).

**Before testing:** an Admin whose permissions were saved before B12a/B13
does not get FET Accounting or Expenses & Receipts automatically (stored
sets are never rewritten). Tick them in Users & Roles → the person →
permissions. The Super Admin always has everything.

- [ ] **Add an expense.** A trip with an operator cost → Expenses card →
  Add expense: Catering, $500, a receipt photo. Saved with a thumbnail;
  the money block shows Gross profit, Expenses (included) −$500.00,
  Profit after expenses $500 lower.
- [ ] **Other needs text.** Category Other with no description: the field
  says required and the save is refused, naming it.
- [ ] **Receipt.** Click the thumbnail: it opens full size. A PDF receipt
  shows a download link instead.
- [ ] **Include / exclude.** As an admin: Exclude all → the badge says
  Excluded, profit goes back up. Include all → down again. Tick one row →
  Exclude selected.
- [ ] **Broker.** As a broker: add an expense to your own trip (no
  include / exclude controls, a note says an approver decides); edit it;
  no Expenses card data for another broker's trip.
- [ ] **Commission.** On a trip with a 10% of profit commission, add an
  included $500 expense: the estimate drops by $50; exclude it: back.
- [ ] **Finance › Expenses & Receipts.** Every expense with trip, client,
  broker, receipt and badge; filters (trip, client, broker, category,
  included, has receipt, departure dates) stay in the URL; two totals
  tiles; Export CSV / Excel; remove and restore (single and bulk); the
  Archived tab still opens receipts.
- [ ] **Reports.** Profit is labelled "after expenses"; Expenses included
  / excluded in the summary; "Expenses by category" below the tiles, and
  in the Excel export as its own sheet and in the PDF.
- [ ] **Never on client documents.** The quote, itinerary and invoice
  PDFs and the client portal show no expense.

## B14a — Broker commission rates & history (3 Dec 2026) · one migration

Built and checked by Claude (Codex out of usage; the developer approved).
B8–B14a test-applied on a throwaway copy (empty schema diff); the grant
SQL run on fixture rows (an Admin with Raise commissions gains Set rates &
overrides once; a null set untouched); the API started on the copy and the
main flow passed there (33 checks): rate change and its refusals, a
WEBSITE client's booking raising a 25% Tribeca-lead commission with a 10%
fee (profit 10,000 → fee 1,000, commission 2,250, net 7,750), lead origin
re-copying it to 40%, an override needing a reason, history and search,
Reports, a first broker raising it, book-from-quote raising it, broker and
referral agent refusals.

**Before testing:** an Admin whose permissions were saved earlier gets Set
rates & overrides from the migration only if their set has Raise
commissions; otherwise tick it in Users & Roles. Super Admin has it.

- [ ] **Set rates.** Users & Roles → a broker → Commission → Change rates:
  own-lead 40, Tribeca-lead 25, fee 10, starts today, a reason. "In force
  today" shows them; History shows "Own-lead 40%" etc. with your name.
- [ ] **No back-dating.** The date picker starts at today; a scheduled
  change (next month) appears under Scheduled, not In force.
- [ ] **Automatic commission.** Book a trip for a client whose lead source
  is Website, assigned to that broker, with a price and operator cost: the
  trip's financial card lists a commission at 25% with "fee 10%", Lead
  origin "Tribeca-generated", Commissions and Tribeca net profit tiles.
  A Direct client gives 40% and "Broker-generated".
- [ ] **Lead origin.** Change → Broker-generated with a reason: the
  commission moves to 40%; the trip's Commission history shows it.
- [ ] **Override.** Commissions → Edit that commission → change the
  percentage: a Reason box appears and is required; saved, the detail
  sheet says "Overridden by hand". Changing the lead origin again now
  leaves it, and the toast says why.
- [ ] **Rate history tab.** Commissions → Rate history: every change;
  search TJ-number, a broker's name or words from a reason.
- [ ] **Broker.** As the broker: My Account shows their current rates
  only; no Rate history tab; no Change on lead origin; the commission's
  percentage and fee are read-only facts in Edit (if they can edit at all).
- [ ] **Reports.** Summary shows Commissions and Tribeca net profit; Broker
  Performance has Commissions and Net profit columns; the Excel export
  has both columns.
- [ ] **Old trips.** A trip booked before B14a says Lead origin "Not set"
  and raised no commission.

### B14a review — 4 Dec 2026

API verified on `tribeca_review`, never the dev or Postman database. Later
B14b–B15b code remains present. The migration chain applied with no schema drift.

- [ ] Set both broker percentages to **0**, book a trip, then edit only its
  commission notes: the save succeeds and the percentage stays 0.
- [ ] Give an Admin **Set rates & overrides** without **Raise commissions**:
  the Edit action on an unpaid broker commission opens only the permitted
  fields; change a percentage with a reason and save successfully.
- [ ] With PAY but no EDIT, settle using the stored terms; no final-amount,
  percentage, management-fee or share input is offered. With EDIT and PAY,
  change the final amount and enter a reason: history shows both final figures.
- [ ] Once PAID, changing a money term is refused; method/reference and notes
  remain editable with their existing permissions.
- [ ] Switch the browser to a different calendar day/time zone. Change rates
  still starts on the company's day, and earlier effective dates are refused.
- [ ] On broker/trip history, use page 2 and reload: the URL retains the page.
  The full Rate history tab also offers rows per page. Check 375/768/1440 px.
- [ ] Override/archive/restore a commission and return to the trip/Reports:
  commission totals and net profit refresh without a hard reload.
- [ ] Export Reports as PDF: summary and per-trip rows include Commissions
  and Tribeca net profit; remove Commissions VIEW and both disappear.

### B14b review — 4 Dec 2026

API flows run on a fresh `tribeca_review` clone; never the dev or Postman
database. Later batches and B14a review fixes remain in the current tree.

- [ ] As a broker, request a transfer with a note. The pending banner names
  requester and receiver; Withdraw closes it. Another broker cannot withdraw
  it, while an approver sees Approve/Decline, with a required decline note.
- [ ] As an approver, approve from the banner and from Trips → Transfer
  requests. The receiver is read-only, FOLLOW is selected and client reassignment
  is unticked. Confirm names the receiver, commission mode and client effect.
- [ ] Transfer directly while another request is pending: it becomes CANCELLED
  and tells its requester. Archive also cancels; an already-moved approval
  returns 409 with cancellation retained. Finished trips refuse transfer.
- [ ] FOLLOW uses the receiver's original-booking-day rates; missing rates
  warn and retain copied terms. Overridden terms stay; PAID/manual/agent rows
  never move. KEEP remains readable by the previous payee after trip reach ends.
- [ ] SPLIT: distinct brokers at 60/40, profit $10,000, fee 10%, rate 30%
  returns $1,620/$1,080. Missing EDIT hides Split; totals other than 100 fail.
  A later share edit above the live 100% total is refused, with a reason needed.
- [ ] Override a provisional final amount then split: history shows the old
  amount and its clearing, along with basis, fee, recipient and share changes.
  A transfer appears in both the old and new brokers' filtered history.
- [ ] Client ownership stays unless the explicit option is selected by a
  CLIENTS · ASSIGN holder; its timeline records the reassignment atomically.
- [ ] Verify a failed confirmation keeps its error inside the dialog; no
  forbidden controls or raw record ids. The client option uses shared Checkbox.
- [ ] At 375/768/1440 px check cards/table, dialogs and no horizontal overflow.
  Transfer status, page size and page survive reload. Timestamps use 24-hour time.
- [ ] Check both brokers' bell notices, approver request notices and decision
  note; the actor receives no self-notice and no request/decision task is created.
## B15a — Referral-agent reimbursements (reviewed 4 Dec 2026)

Automated verification uses `tribeca_review` only; the owner still checks these
screens after the pending migrations are deployed. Postman is deferred.

- [ ] Give an agent REIMBURSEMENTS · VIEW/CREATE and an admin VIEW/APPROVE/PAY/
  ARCHIVE/EXPORT. Existing stored sets do not gain new grants automatically;
  the owner grants agent CREATE (staff cannot hold or grant it).
- [ ] Portal → Expenses → Submit: enter date, category, amount, description,
  purpose and a PDF/JPG/PNG receipt. Other requires its description. Pick an
  own referral; future dates, a missing receipt and unsupported types fail.
- [ ] Leave a changed form: Cancel and navigation ask before discarding it.
  Removing CREATE hides Submit/Edit/Withdraw and refuses direct form visits.
- [ ] Desk → Finance → Reimbursements: status tabs, agent/category/date/search,
  pagination and reload preserve URL state. All and Archived CSV/XLSX export
  successfully; below lg the same rows use cards, with honest empty values.
- [ ] Request information with a note. The agent sees the note and replies;
  resubmission returns to Pending and notifies approvers. Check own referral
  labels and the receipt image preview/PDF download, including original bytes.
- [ ] Approve lower: a note is required; higher is refused. Confirmation names
  the request, amount and note. Decline/Reopen keep every history event.
- [ ] Record one payment of the approved amount with date/method/reference;
  future dates and repeated payments fail. A refusal stays inside confirmation.
  Undo with a reason clears payment fields and retains both events.
- [ ] Transactions shows a separate OUT reimbursement; Reports shows overhead
  by payment date. Unpay removes that cash figure without altering trip profit,
  net profit or commission amounts. Hidden without REIMBURSEMENTS · VIEW.
- [ ] Agent history shows desk actors as Tribeca Jets; desk history names staff.
  Another agent gets 404 on the claim/receipt; a broker cannot submit/approve;
  Accountant cannot read claims or client data through these routes.
- [ ] Withdraw an open claim: absent from portal, visible in desk Archived;
  detail opens there and Restore retains history. Agent detail lists its claims.
- [ ] Portal dashboard shows decision/year totals from the server. Bell notices
  link to the portal with no desk View all; decision notes and paid notice show.
- [ ] Check list, detail, receipt, form and confirmations at 375/768/1440 px;
  no horizontal overflow and all timestamps use 24-hour time.

## B15b — Ask AI shared engine (reviewed 4 Dec 2026)

Use the migrated review copy and a local fake provider for these checks until
Ari approves the integration. Do not send a real CRM question to OpenAI.

- [ ] Default off: no header button or keyboard-opened panel; staff status
  returns only enabled=false and ask answers 409. Accountant and referral
  agents get 403 on status, suggestions, ask and reset.
- [ ] Settings → WhatsApp & AI → Ask AI: only Super Admin sees/uses its
  switch. On requires current password and configured key; wrong/missing
  password and missing key fail. Off needs no password. Switching Ask AI
  leaves the WhatsApp switch unchanged; the header reflects the new status.
- [ ] As a broker, ask for clients and invoices: only their reached records
  return. Compare with ALL reach. A tool without module VIEW returns a
  refusal; commission history also needs EDIT. No documents, proposals or
  own-timezone writes can dispatch from Ask AI, even if requested directly.
- [ ] Ask for expenses/reimbursements: $420.05 stays $420.05, approved
  amounts retain cents and an absent approval stays blank. Ask for “my
  commission rates” without supplying a UUID; use the caller's current rates.
- [ ] Ask a workflow question; how_to returns the existing guide. Ask about
  current CRM data after changing it: tools reread it, never guess from a
  prior answer. Failed tools are explained as failures, never zero.
- [ ] At 375/768/1440 px, send enough questions for scrolling. New questions
  and answers scroll into view, Thinking shows during the request, the input
  stays usable and the panel stays within the viewport. Errors show API words.
- [ ] Verify bold, bullets and line breaks; HTML stays text. TJ/Q/INV/COM
  links open scoped list searches only with the target module's VIEW.
- [ ] New conversation and typed reset/new clear the panel and Redis memory.
  Different users keep separate six-exchange/30-minute memories; tool payloads
  are absent. Sign out/in: the browser shows none of the previous user's turns.
- [ ] Ask/reset audits contain tool names/outcome only, never question/answer
  text. With the fake provider unavailable or five rounds exhausted, record
  unavailable/too_many_steps and keep those responses out of memory.
- [ ] Check the 20/minute per-user cost refusal and that another user's
  allowance is independent. The switch ends off after testing.
- [ ] WhatsApp still handles confirmations, cancellation, document delivery,
  phone memory and history as before; existing WhatsApp tests remain unchanged.
