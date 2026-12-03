# Codex prompt — Feedback B8: quick fixes from Ari's answers

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

Six items, all decided by Ari's written answers of 2 Dec 2026
(`reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`, questions in
brackets). The plan is `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan,
3 Dec 2026"; the tracker is `docs/FEEDBACK_TRACKER.md`. **One migration**
(see below). Each item is independent: if one does not match the code,
report it and carry on with the rest.

| # | ID | Item |
|---|---|---|
| 1 | R2-C2, R2-C2b | Desk **Add Referral** on the Referrals page (Q10); **Referred by** on clients and leads: a referral agent, a broker, or a typed name (Q9) |
| 2 | R2-C6 | A **Contract** document category beside Charter Agreement (Q13) |
| 3 | R1-11 rule | Instant Estimate: the minimum billable hours are **optional**, applied per leg, per day or per trip, editable, **off by default** (Q14) |
| 4 | R2-C4 | An **FBO directory** per airport (name, full address, phone, email), and a departure and arrival FBO on **every leg** (Q12) |
| 5 | R2-C5 | Airports **editable in the itinerary builder**; the edit is written to the trip's leg (Q11) |
| 6 | R2-N | One **company-wide switch** for notification emails; the trip approval, approval decision and assignment emails move into `notify()`, so they reach the bell too (Q18) |

Read AGENTS.md in full first. Every rule applies; the ones most in play are
named per item.

## What exists today (read it before changing it)

- **Referrals.** `POST /referrals` already accepts a staff caller with
  `agentId` (`referrals.service.ts` ~326 — refuses without one). The desk
  page `app/dashboard/referrals/page.js` has no create button. The portal's
  `components/portal/SubmitReferralForm.jsx` + `useSubmitReferral` is the
  agent's form. `ReferralResourcesCard.jsx` ("Portal Resources") is the
  agent resource library — leave it, but give its header a one-line
  description (item 1).
- **Clients** have `leadSource` (incl. `REFERRAL`) and `leadSourceOther`
  (B3: required when OTHER, cleared on a source change —
  `LeadSourceOtherField.jsx` is the pattern). Nothing records *who*
  referred a client.
- **Document categories:** `DocumentCategory` enum
  (`prisma/schema/document.prisma`), labels in `Frontend/src/lib/document.js`,
  operator subset in `AddOperatorDialog.jsx` ~86.
- **Estimate:** `charter-rates.estimate.ts` `estimateLeg()` always applies
  the category's `CharterRate.minimumHours` per leg; `estimate()` in
  `charter-rates.service.ts` doubles a round trip. Screen:
  `components/quotes/estimate/InstantEstimateDialog.jsx`.
- **FBOs are free text:** `Airport.assignedFbo` (the default) and
  `Itinerary.departureFbo` / `arrivalFbo` (one pair per itinerary,
  overriding the airport default). No address or contact anywhere.
  Read by `itineraries.service.ts`, `client-portal.service.ts`,
  `common/pdf/pdf.templates.ts`, `trips.service.ts`, the airports DTO and
  service, and on the frontend `BuildItineraryDialog.jsx`,
  `ItineraryPreview.jsx`, `ClientPortalView.jsx`, `lib/itinerary.js`,
  `lib/airport.js`, `AddAirportDialog.jsx`, `AirportDetailsSidebar.jsx`,
  `AirportCard.jsx`, `AirportsTableRow.jsx`. Grep `assignedFbo` and
  `departureFbo` — every hit is in scope.
- **Trip legs** are updated in place by id (`trips.service.ts`
  `writeLegs`, ~1451); `legSchema` in `trips/dto` (~68).
- **Notifications:** `NotificationsService.notify()` writes the bell row
  and queues the email. Three emails still bypass it, sent straight from
  `trips.service.ts`: `sendTripApprovalNotification` (~728, to approvers),
  `sendTripApprovalDecisionNotice` (~1643, ~1714, to the trip's broker),
  `sendTripAssignment` (~655, to the newly assigned broker). Each also
  writes a task; the tasks stay.

## Migration (one, hand-written, read before it ships)

`prisma/migrations/<timestamp>_b08_quick_fixes/migration.sql`:

1. `ALTER TYPE "DocumentCategory" ADD VALUE 'CONTRACT' AFTER 'CHARTER_AGREEMENT';`
2. `clients`: `referredByUserId uuid NULL` (FK `users`, `ON DELETE SET
   NULL`), `referredByName varchar(200) NULL`, index on
   `referredByUserId`.
3. `airport_fbos` (model `AirportFbo`): `id`, `airportId` (FK, Restrict),
   `name varchar(200)`, `addressLine varchar(300) NULL`, `city
   varchar(120) NULL`, `region varchar(120) NULL`, `postalCode
   varchar(20) NULL`, `country varchar(120) NULL`, `phone varchar(40)
   NULL`, `email varchar(254) NULL`, `notes text NULL`, the **four audit
   columns and the six archive columns** (AGENTS: every model). Index
   `(airportId, deletedAt)`.
4. `airports.defaultFboId uuid NULL` (FK `airport_fbos`, `ON DELETE SET NULL`).
5. `trip_legs.departureFboId`, `trip_legs.arrivalFboId` — `uuid NULL`, FK
   `airport_fbos`, `ON DELETE SET NULL`.
6. `company_settings.notificationEmailsEnabled boolean NOT NULL DEFAULT true`.
7. `NotificationKind`: `ADD VALUE` `TRIP_APPROVAL_REQUESTED`,
   `TRIP_APPROVAL_DECIDED`, `TRIP_ASSIGNED`.
8. **Backfill, then drop — in this order, nothing lost:**
   - every non-blank `airports.assignedFbo` → one `airport_fbos` row
     (name = the text, trimmed) on that airport, and
     `airports.defaultFboId` = that row;
   - every non-blank `itineraries.departureFbo` → find-or-create an
     `airport_fbos` row by (airport, case-insensitive name) at the
     **origin of the trip's first live leg**, and set that leg's
     `departureFboId` if null; `arrivalFbo` likewise at the **destination
     of the first live leg** → its `arrivalFboId`;
   - then `DROP COLUMN airports.assignedFbo`, `itineraries.departureFbo`,
     `itineraries.arrivalFbo`.
   Write the backfill as plain SQL in the migration. Put a comment above
   each `DROP COLUMN` saying where its data went (AGENTS: "Read every
   generated migration" — a DROP must be explained). Report how a
   multi-leg itinerary's text lands (first leg only) in your report.

Generate the Prisma client after. Do **not** apply the migration.

## 1. Referrals — Add Referral and Referred by (Q9, Q10)

**Add Referral (desk).**
- A button on the desk Referrals page, shown only with
  `canAccess(Module.REFERRALS, Action.CREATE)` (hide, do not disable).
- It opens a dialog with the **same fields as the portal's submit form**
  plus a required **referral agent** (`ReferralAgentPicker`). Do not
  copy the portal form: lift its field block into a shared component
  (`components/referrals/ReferralFields.jsx` or similar) used by both the
  portal form and the desk dialog (AGENTS: "Never duplicate code"). The
  portal form keeps its behaviour exactly.
- It posts to the existing `POST /referrals` with `agentId`. No backend
  change is expected; if one is needed, report why.
- Success toast and invalidation in the hook (AGENTS: hooks own side
  effects). The new row is the first in the table (newest-first).

**Portal Resources.** Under the card's "Portal Resources" header add one
muted line: "Files your referral agents can open from their portal —
brochures, the aircraft guide, programme terms." No other change.

**Referred by (clients and leads).**
- Two columns on `Client` (migration 2): `referredByUserId` (a referral
  agent **or** a broker — `REFERRAL_AGENT` or one of the roles in
  `BROKER_ROLES`' backend equivalent; find the backend list, do not write
  a new one) and `referredByName` (typed name). **At most one of them** is
  set: both → 400 on `referredByName`, "Choose a person or type a name, not
  both".
- Shown, and accepted, **only when `leadSource` is `REFERRAL`**. Changing
  the source away from REFERRAL clears both in the same write — exactly
  the `leadSourceOther` rule from B3. Neither is required.
- Server check on a picked user (AGENTS: "A write re-checks what was
  picked"): exists, not deleted, role is a referral agent or broker role
  → otherwise a named 400 ("That person can't be a referrer"). Validate
  only when the value changes (AGENTS: "Validate a foreign key only when
  it is actually changing").
- DTOs: create — both `.optional()`; update — `.nullable().optional()`,
  its own `z.object`, never `.partial()` (AGENTS). Add both to the client
  list **and** detail selects, the user as `{ id, firstName, lastName,
  role }` (AGENTS: "A field the DTO accepts must be in the select").
  The backend broker-role list is in `common/authorization/roles.ts`
  (already used by `clients.service.ts`); the pickers are
  `components/users/BrokerPicker.jsx` and `ReferralAgentPicker.jsx`.
- Frontend: a `ReferredByField` component (`components/clients/`), used
  by `AddClientDialog.jsx` and `AddLeadDialog.jsx` (and the client edit
  form if separate). A small switch: **"Person in the CRM"** →
  a `RecordPicker` wrapper listing referral agents and brokers (extend
  `BrokerPicker`/`ReferralAgentPicker` params or add a thin
  `ReferrerPicker` over the users list with `role` filters — no
  `limit: 100` list); **"Type a name"** → `CommonInput`. Payload through
  `optionalText` (`lib/form.js`).
- Display: the client detail sidebar shows "Referred by: <name>" (the
  user's name, or the typed name), "—" when the source is Referral and
  nothing is on file. Nothing when the source is not Referral.
- Audit: the existing client update audit covers it; add the two field
  labels to the timeline's label map (B2's shared map) so the timeline
  says "updated referred by".
- **Not in scope:** Referred by does **not** create a `Referral` row or a
  commission. Say so in the report; the desk uses Add Referral for a
  referral the agent should be paid on.

## 2. Contract category (Q13)

- Enum value `CONTRACT` (migration 1), label **"Contract"** in
  `lib/document.js`, listed right after Charter Agreement. Not sensitive
  (`isSensitive` unchanged; add a spec line).
- Add it to the operator category list too (`AddOperatorDialog.jsx`).
- Charter Agreement is unchanged.

## 3. Minimum billable hours — optional (Q14)

**Rule (Ari):** "Make this an optional field that can be applied per leg,
per day or per trip. Users should be able to enter, adjust, override or
disable the minimum… Default to no minimum unless one is selected."

- `estimateSchema` gains `minimum`, optional:
  `{ mode: 'NONE' | 'PER_LEG' | 'PER_DAY' | 'PER_TRIP', hours?: number,
  days?: number }`. Absent = `NONE`. `hours` (0.1–24, one decimal,
  `optionalNumber`): when absent and mode ≠ NONE, use the category's
  `CharterRate.minimumHours`; if that is null too, the minimum is 0 and
  the response says `minimumApplied: null` for that category. `days`:
  whole, 1–60, required only for `PER_DAY` (400 naming it otherwise).
- Arithmetic, as pure functions in `charter-rates.estimate.ts` with tests
  (`legs` = 1 one-way, 2 round trip; `f` = flight hours per leg):
  - `NONE`: billed = `f × legs`
  - `PER_LEG`: billed = `max(f, min) × legs` (today's behaviour)
  - `PER_TRIP`: billed = `max(f × legs, min)`
  - `PER_DAY`: billed = `max(f × legs, min × days)`
  Round as today (hours to 0.1, money to the cent, via the existing
  rounding — no second copy).
- Response per category: keep every field; `billedHoursPerLeg` becomes
  meaningful only for NONE/PER_LEG — keep it, and add
  `minimumApplied: { mode, hours, days } | null`. Update the
  `@ApiOperation` description (it says "never below its minimum").
- **Do not change `CharterRate.minimumHours`** — it stays the rate table's
  suggested value.
- Screen (`InstantEstimateDialog.jsx`): a "Minimum hours" control,
  default **None**, with options Per leg / Per day / Per trip
  (`CommonSelect` — a fixed set), an hours input prefilled from the
  chosen category's rate when one is on file (a prefill the user can
  change, not a hidden default), and a days input only for Per day.
  Changing them re-estimates. The quote it creates carries the estimate
  as before (B1's carry-over unchanged).

## 4. FBOs — a directory per airport, a pair per leg (Q12)

**Rule (Ari):** "Each leg must have its own departure and arrival FBO.
Include the FBO name, full address and contact information for both
locations on every leg of the itinerary."

**Backend — `AirportFbo` (migration 3, 4).** A new small module
(`modules/airport-fbos/` or inside `airports/` — your call, say which),
following the Airports module's patterns exactly:
- `GET /airport-fbos?airportId=…` — paginated (`paginate`, `meta`),
  `archived` via `archiveQuerySchema`, search across name and city,
  newest-first default. **Open read** (session only) with `@StaffOnly()`
  (AGENTS: "Reads are open"). `GET /airport-fbos/:id` (archived rows load).
- `POST`, `PATCH /:id`, `DELETE /:id` (archive), `POST /:id/restore`
  (`@HttpCode(200)`) — all `@RequireAccess(Module.AIRPORTS, Action.EDIT)`.
  An FBO is airport data, so it uses the Airports permission: **no new
  catalogue entry**. Update schema is its own `z.object`, every field
  optional, no defaults. Audit rows on the **Airport** (`airport.fbo_added`,
  `…_updated`, `…_archived`, `…_restored`, metadata: FBO name).
- `airportId` on create is checked with `AirportsService.usable()`
  (AGENTS: "A picked airport is checked with usable").
- `Airport` gets `defaultFboId` in place of `assignedFbo`: DTO field
  (`z.uuid().nullable().optional()`), checked to be a live FBO **of that
  airport** (400 otherwise), selected on list and detail as
  `{ id, name }` (detail: the full FBO).

**Backend — legs (migration 5).**
- `legSchema` gains `departureFboId` and `arrivalFboId`,
  `z.uuid().nullable().optional()`.
- **Absent means keep; null means clear.** `writeLegs` must not write
  `?? null` for these two (every existing caller — the trip form, quote
  booking, the WhatsApp tools — sends legs without them and must not wipe
  them). New legs start null.
- When a value **changes**, check: a live FBO whose airport is that leg's
  origin (departure) / destination (arrival) → 400 naming the leg
  otherwise ("Leg 2's arrival FBO is not at KTEB"). Changing a leg's
  airport without sending its FBO clears that side's FBO (it would now be
  at the wrong airport) — test it.
- Trip detail select: each leg carries `departureFbo` / `arrivalFbo` as
  full FBO objects (name, address fields, phone, email).

**What a document shows (itinerary preview, PDF, client portal).** Per
leg, "Departure FBO" and "Arrival FBO": name, address on one or two
lines, phone, email — each line only when on file (never invented). A leg
with no FBO falls back to its airport's default FBO, as today's
"absent means the airport's default". Neither → "FBO not on file".
FBO contact is not operator-only data; it may appear on client documents.
Update `pdf.templates.ts`, `ItineraryPreview.jsx`, the client-portal
service and view, `lib/itinerary.js`. **One** FBO-block renderer per
side (React component; PDF block in `common/pdf/`), not one per screen.

**Frontend — airports.** Airports has no detail page; its detail view is
`components/airports/AirportDetailsSidebar.jsx` (opened from
`AirportsContainer.jsx`). Add an **FBOs** section there:
list (name, city, phone), Add / Edit / Archive / Restore behind
`canAccess(Module.AIRPORTS, Action.EDIT)`, an Archived tab, and "Make
default" (sets `defaultFboId`). One `FboDialog` for add and edit (fields
above; `CommonInput`; payload via `lib/form.js`). The Add/Edit Airport
dialog's free-text "Assigned FBO" becomes a "Default FBO" picker over that
airport's FBOs (edit only — a new airport has none yet). Table row and card
show the default FBO's name.

**Frontend — FboPicker.** A `RecordPicker` wrapper (AGENTS: "A dropdown
over a server list is RecordPicker"), `params: { airportId }`, option
label = name, description = city. When the person may edit airports, it
offers "Add FBO" opening the same `FboDialog` pre-set to that airport, and
selects the new FBO on save.

## 5. Airports and FBOs in the itinerary builder (Q11)

**Rule (Ari):** "Keep airports populated from the selected trip by
default, but allow manual airport changes directly within the itinerary
builder." **Our decision:** the change is written to the **trip's leg**,
so the trip, the schedule and the itinerary never disagree (AGENTS: "Never
store a figure beside the parts it is computed from" — the Itinerary
section).

- `BuildItineraryDialog.jsx`: replace the single departure/arrival FBO
  text pair with a **Legs** section — one row per live leg (sequence,
  date): origin `AirportPicker` + departure `FboPicker`, destination
  `AirportPicker` + arrival `FboPicker`. Prefilled from the trip. Adding
  or removing legs stays on the trip form (say so under the section).
- The itinerary create/update DTO gains optional `legs: [{ id,
  originAirportId, destinationAirportId, departureFboId?, arrivalFboId? }]`
  — **only ids of the trip's own live legs**, never new ones (400
  otherwise). `departureFbo` / `arrivalFbo` leave the DTO.
- `ItinerariesService` passes `legs` to a new
  `TripsService.updateLegsFromItinerary(tx, user, tripId, legs)` **inside
  the itinerary's transaction**. It reuses `writeLegs`' checks
  (`assertAirports`, same-airport, the FBO checks above, `legProblem`)
  and writes the trip leg audit as a trip edit does. Never a raw Prisma
  write into `trip_legs` from the itineraries module (AGENTS:
  "Cross-module reads go through the owning module's service").
- Permission: changing legs needs **`TRIPS · EDIT`** as well as the
  itinerary permission. Check with `canDo(user.access, …)` in the
  service → 403 naming it. The dialog shows the leg pickers read-only
  when `canAccess(Module.TRIPS, Action.EDIT)` is false, with one line
  saying airports and FBOs are changed by someone who can edit the trip,
  and **omits `legs` from the payload** (AGENTS: hiding the control but
  posting its value is how edits came back 403).
- Send `legs` only when something in them changed.

## 6. Notification emails — one company switch (Q18)

**Rule (Ari):** "One company-wide on/off switch for notification emails,
controlled by an authorized admin."

- Setting `notificationEmailsEnabled` (migration 6), default **on**.
  Field in `settings.dto.ts` (`z.boolean().optional()`),
  `settings.view.ts` (its section — add a `notifications` section if none
  fits), frontend `SETTINGS_FIELDS` (`lib/settings.js`) and a toggle on
  the Settings screen: "Email notifications — send a copy of every
  notification by email. The bell always shows them." Editing it needs
  the existing Settings edit permission; nothing new.
- `NotificationsService.notify()` reads it with `await settings.read()`
  (AGENTS: "A setting is read by the module it governs") and, when off,
  writes the bell rows and **queues no email**. The bell is never
  switched off.
- **Not covered by the switch:** invitations, password resets and their
  codes, two-factor codes, the "password changed" notice, and composed
  emails (`POST /emails`). They are account security or a person's own
  send. Say so under the toggle in one muted line.
- **Move the three direct emails into `notify()`**, with new kinds
  (migration 7) and their eyebrows in `EYEBROWS`:
  - `TRIP_APPROVAL_REQUESTED` → each approver (today's recipients),
    link to the trip; replaces `sendTripApprovalNotification`.
  - `TRIP_APPROVAL_DECIDED` → the trip's broker, title says approved or
    declined, body carries the reason when declined; replaces
    `sendTripApprovalDecisionNotice` (both call sites).
  - `TRIP_ASSIGNED` → the newly assigned broker; replaces
    `sendTripAssignment`.
  Keep the tasks exactly as they are. Keep the booking dedupe: an
  approver who got `TRIP_APPROVAL_REQUESTED` by email is in
  `noEmailFor` for `TRIP_BOOKED` (today's `alreadyEmailed`). `notify()`
  must report who it emailed for that — if the switch is off, nobody was.
  Delete the three `MailService` methods and their templates once nothing
  calls them (grep), and their specs with them.
- `MODULES.md` §26: the Notifications "Email / in-app channels" row →
  ✅, reader `NotificationsService.notify()`.

## Tests (vitest)

- Referred by: both set → 400; non-REFERRAL source clears both; a
  picked user of the wrong role → 400; unchanged value not re-validated.
- `isSensitive(CONTRACT)` is false.
- Estimate: each of the four modes, one-way and round trip; hours absent
  → rate's minimum; both absent → no minimum; `PER_DAY` without `days` → 400.
- FBOs: `airportId` via `usable`; default FBO must belong to the airport;
  leg FBO at the wrong airport → 400; **legs sent without FBO fields keep
  them**; changing a leg's airport clears that side's FBO.
- Itinerary legs: unknown or another trip's leg id → 400; without
  `TRIPS · EDIT` → 403; with it, the trip leg changes in the same
  transaction.
- Notifications: switch off → bell rows written, no email queued; the
  three kinds go to the right recipients; dedupe with `TRIP_BOOKED`
  still holds.

## Postman (write the builders; do not run them)

Use `postman/builder_common.py` for any new builder (AGENTS: Postman).
- New folder for Airport FBOs (list, read, create, update, archive,
  restore, the 400s and 403s), with its own login and a teardown request
  that archives the probe; placed with `collection_order.place_folder()`.
- Clients: `referredByUserId` / `referredByName` in create/update bodies
  as comment lines; a `400 · Both referrer fields` example.
- Charter Rates estimate: `minimum` in the body; a `400 · Per day
  without days` example.
- Trips and Itineraries: the leg FBO fields; itinerary `legs`; a
  `403 · No trip edit` example.
- Settings: `notificationEmailsEnabled`.
Comments to the right of fields (`rewrite_body_comments.py`). Do not run
builders or Newman.

## Docs (same pass)

- `docs/MODULE_FEATURE_STATUS.md`: Referrals, Clients, Airports, Trips,
  Itineraries, Charter Rates / Instant Estimate, Settings, Notifications.
- `docs/MODULES.md` §26 (item 6).
- `AGENTS.md`: add one durable rule — "An FBO is a record, not a string:
  `AirportFbo`, picked per leg (`TripLeg.departureFboId` /
  `arrivalFboId`), absent on a leg falls back to the airport's default" —
  in part two near the itinerary rules. Nothing else unless you find a
  new durable rule; say which.
- Do **not** edit `HANDOFF.md`, `docs/FEEDBACK_TRACKER.md`,
  `docs/DEVELOPER_TEST_CHECKLIST.md`, `docs/feedback-replies/` or
  `reply-to-ari.txt` — the reviewer does those.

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

Before calling it done: grep both apps for `assignedFbo`, `departureFbo`,
`arrivalFbo` (only the migration and the new names may remain), and for
`AM`/`PM`/`hour12` in anything you touched (AGENTS: 24-hour clock).

## Report

Write it to `docs/codex-reports/feedback-b08-quick-fixes.txt`, with a
short summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. The migration SQL in full.
4. Decisions left to you (module placement for FBOs, the referrer picker
   shape, anything the brief did not cover).
5. Run output (counts).
6. Confirmation: nothing committed, migration not applied, no database or
   `.env` touched, builders and Newman not run (`git status`).
