# Codex prompt — Feedback B14b: trip transfer, and the commission that follows it

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

**Prerequisite: B14a is built** (`COMMISSIONS · EDIT`, broker rates, the
automatic broker commission with `rateId`, `CommissionChange`). Read
`docs/codex-prompts/feedback-b14a-commission-rates.md` and its report
first.

---

## What this batch is

Two pieces of Ari's feedback about handing a trip to another broker:

> **19 Nov, Trips 3** "Trip transfer. A user can transfer a trip to
> another user. If a broker does it, the broker adds a short note and an
> admin has to approve it. If an admin does it, no approval is needed."

> **Q8** "Transferring a trip should not automatically transfer the
> client. Add a separate option to permanently reassign the client to
> another broker or admin. Commission should follow the trip by default,
> but admins must be able to allocate, adjust or split commission between
> the original broker, receiving broker or other eligible parties."

| # | ID | Item |
|---|---|---|
| 1 | R2-T3 | **Direct transfer** by a holder of `TRIPS · ASSIGN`, with an optional note — one path, which today's broker field in the trip form also goes through |
| 2 | R2-T3 | **Transfer request** by a broker (note required) → an approver approves or declines; notifications both ways |
| 3 | Q8 | The **commission follows the trip** by default; the approver can keep it with the original broker or **split** it |
| 4 | Q8 | **The client stays** with their broker; reassigning the client is a separate, explicit option |

**Decisions taken for Ari (stated in `reply-to-ari.txt` §2):**

- Who approves: anyone holding **`TRIPS · ASSIGN`** ("Reassign trips" —
  Admin by default). A request needs only `TRIPS · EDIT` on a trip in the
  requester's reach. **No new catalogue action.**
- "Follow the trip" moves the broker's commission to the receiving
  broker **with the receiving broker's rates in force on the original
  booking date**, for the booking's lead origin. A split is two broker
  commissions with shares adding up to 100%, each on its own broker's
  rate.
- One pending request per trip at a time; the requester can withdraw it.
- The client-reassign option on the transfer dialog is **unticked by
  default** and shown only to someone holding `CLIENTS · ASSIGN`.

Plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan" → B14. **One
migration.**

Do **not** read AGENTS.md in full — it is long and every batch paid for it. Read only the sections named here (search by heading), plus any section a file you change points you to. Most in play: "Permissions are per person"
(`TRIPS · ASSIGN` is the B10-Nov example of a narrower control mirrored
exactly — the form omits the field it may not send), "A write re-checks
what was picked", the notification bullets ("Who is told is decided where
the event happens", `notify()`, never its own task), "Never upsert a model
that has a partial unique index", "Read every generated migration", and
B14a's commission section.

## What exists today (read it before changing it)

- `PATCH /trips/:id` with `assignedBrokerId` needs `TRIPS · ASSIGN`
  (`assertMayReassign`, `trips.service.ts` ~505) and calls
  `notifyBrokerAssigned` (~760: a `TRIP_ASSIGNED` task **and** a
  notification). Trip create and `bookFromQuote` set a broker too.
- Broker reach on trips is `assignedBrokerId = me OR null`
  (`visibilityScope`, ~485). After a transfer the original broker no
  longer reaches the trip.
- Commissions: B14a's automatic BROKER row (`rateId`, `leadOrigin`,
  `managementFeePercent`, `overridden`), `CommissionChange` (kinds RATE,
  OVERRIDE, LEAD_ORIGIN). A commission's `brokerId` is whose list it sits
  on.
- Clients: reassigning a client already exists (`CLIENTS · ASSIGN`, the
  client edit form and its assign-broker dialog).
- `NotificationKind` (`prisma/schema/notification.prisma`) has
  `TRIP_ASSIGNED`, `TRIP_APPROVAL_REQUESTED`, `TRIP_APPROVAL_DECIDED`.
  Trip approval finds approvers by resolving each active user's set
  (`resolveAccess`, ~861) — reuse that finder, don't write a second one.

## Migration (one, hand-written, read before it ships)

1. Enum `TripTransferStatus`: `PENDING`, `APPROVED`, `DECLINED`,
   `WITHDRAWN`, `CANCELLED` (closed by the system — the trip moved some
   other way, or was archived).
2. `trip_transfers` (`TripTransfer`): `tripId` (FK, Restrict),
   `fromBrokerId uuid NULL` (FK users, SetNull — null when the trip had
   no broker), `toBrokerId uuid NOT NULL` (FK users, Restrict), `status`,
   `note varchar(500) NULL` (required on a request — service rule),
   `decidedAt timestamptz NULL`, `decidedById uuid NULL`, `decisionNote
   varchar(500) NULL`, `commissionMode` enum `FOLLOW | KEEP | SPLIT`
   NULL (set on approval / direct transfer), `clientReassigned boolean
   NOT NULL DEFAULT false`, four audit columns. **Not soft-deletable**:
   a transfer is a request with a decision, closed by status, never
   removed — add it to AGENTS beside notifications ("carries the four
   audit columns, no archive trail") with that reason.
3. **Partial unique index** `trip_transfers_one_pending` on `(tripId)`
   `WHERE status = 'PENDING'`, declared with the `partialIndexes` preview
   feature (AGENTS). Never `upsert` this model.
4. `commissions.sharePercent numeric(5,2) NOT NULL DEFAULT 100` (CHECK
   `> 0 AND <= 100`).
5. `CommissionChangeKind` `ADD VALUE 'TRANSFER'`, `ADD VALUE 'SPLIT'`
   (separate statements — Postgres refuses to use a new enum value in the
   same transaction; follow the pattern other enum additions used).
6. `NotificationKind` `ADD VALUE 'TRIP_TRANSFER_REQUESTED'`, `ADD VALUE
   'TRIP_TRANSFER_DECIDED'`.

## 1. One transfer path (direct)

`TripsService.transfer(tx, actor, trip, { toBrokerId, note?,
commission, reassignClient })` is the **only** code that changes
`assignedBrokerId` on an existing trip. Callers:

- `POST /trips/:id/transfer` (`TRIPS · ASSIGN`) — `{ toBrokerId, note?,
  commission: { mode: 'FOLLOW' | 'KEEP' | 'SPLIT', split? }, reassignClient?
  }`. Writes a `TripTransfer` row with `status APPROVED`, `decidedById`
  = actor (a direct transfer is its own approval — the record reads the
  same either way).
- `PATCH /trips/:id` with `assignedBrokerId`: keeps working for the edit
  form and old callers, and **delegates** to `transfer()` with `mode
  FOLLOW`, no note, no client reassign. Setting it to null (unassigning) is
  also a transfer to nobody — handle it: `toBrokerId` null is allowed only
  here, the commission stays as it is (KEEP), and it is recorded.
- B14a's "first broker on a trip that had none" goes through here too and
  raises the automatic commission (`raiseForBooking`) instead of moving
  one.

Rules:
- `toBrokerId` passes `assertBroker` (live, not suspended) and differs
  from the current broker (400 "TJ-1048 is already with Dana").
- An archived, cancelled or completed trip: allowed? **Completed and
  cancelled: refused** (400 — a finished trip's commission is settled
  money; split it in Commissions instead). Archived: refused (writes use
  `findLive`).
- A pending request on the trip is **closed as `CANCELLED`** in the same
  transaction, and its requester told (item 2's decided notification,
  "closed: the trip was transferred by <name>").
- Audit on the Trip: `trip.transferred` (from, to, mode, request id when
  approved from one — never the note text).
- Notify the receiving broker with the existing `TRIP_ASSIGNED` notice
  (and its task — keep `notifyBrokerAssigned` as is), unless they are the
  actor. Tell the **previous** broker too (`TRIP_TRANSFER_DECIDED`,
  "TJ-1048 moved to Dana"), unless they are the actor — they lose sight
  of the trip, so they must hear about it.

## 2. Transfer requests (broker → approver)

- `POST /trips/:id/transfer-requests` — needs `TRIPS · EDIT` and the trip
  in reach (404 otherwise). `{ toBrokerId, note }` — **note required**
  (3–500 chars; Ari: "the broker adds a short note"). A caller who holds
  `TRIPS · ASSIGN` is told to transfer directly (400, "You can transfer
  this trip yourself") — the screen never offers them the request form.
  One pending per trip (the partial index answers a race; catch P2002 →
  409 "A transfer of TJ-1048 is already waiting for approval").
- `GET /trips/transfer-requests` — paginated: approvers (`ASSIGN`) see
  all; anyone else sees only their own requests. Filters `status`,
  `tripId`, `toBrokerId`, `fromBrokerId`. `GET /trips/:id` carries the
  trip's pending request (id, to, note, requested by, when) for the
  banner.
- `POST /trips/transfer-requests/:id/approve` (`ASSIGN`) — `{ commission,
  reassignClient?, decisionNote? }` → re-checks the request is PENDING
  and the trip is **still with `fromBrokerId`** (409 "TJ-1048 has moved
  since this was requested" otherwise, and the request becomes
  CANCELLED), then calls `transfer()` in the same transaction and sets the
  request APPROVED.
- `POST /trips/transfer-requests/:id/decline` (`ASSIGN`) — `{
  decisionNote }` required. Status DECLINED.
- `POST /trips/transfer-requests/:id/withdraw` — the requester only
  (403 for anyone else who can see it; 404 for someone who cannot).
- **Notifications** (`notify()`, never a task — AGENTS):
  `TRIP_TRANSFER_REQUESTED` to every active holder of `TRIPS · ASSIGN`
  except the requester, linking to the trip; `TRIP_TRANSFER_DECIDED` to
  the requester on approve / decline / system cancel, with the decision
  note in the notice body; on approval the receiving broker also gets
  `TRIP_ASSIGNED` from item 1.
- Archiving a trip cancels its pending request (same transaction as the
  archive — beside the open system tasks it already archives).
- Audit on the Trip for each step (`trip.transfer_requested`,
  `…_approved`, `…_declined`, `…_withdrawn`, `…_cancelled`).

## 3. The commission follows (Q8)

Applies to the trip's **automatic broker commission(s)** — live BROKER
rows with `rateId` — that are **not PAID**. Hand-raised, referral-agent,
client and manual rows are never touched (they are not "the broker's
commission"). If there is no such row, nothing happens and the response
says so.

- **FOLLOW** (default): the row's `recipientUserId` and `brokerId` become
  the receiving broker; its terms are **re-copied from the receiving
  broker's rate in force on the original booking date** for the trip's
  lead origin (B14a's `rateOn`). The receiving broker has no rate on that
  date → keep the copied terms and say so in the response (`warning`).
  An `overridden` row keeps its overridden terms (a person decided them)
  and only changes recipient.
- **KEEP**: the row stays with the original broker (who may no longer see
  the trip — their commission is still theirs and still on their list).
- **SPLIT**: `split: [{ brokerId, sharePercent }]`, two or more entries,
  shares summing to exactly 100, brokers distinct and each passing
  `assertBroker`, the original and/or receiving broker and any other
  broker. Needs **`COMMISSIONS · EDIT`** as well as `TRIPS · ASSIGN`
  (403 naming it otherwise). The existing row becomes the first entry's;
  new BROKER rows are created for the rest, each with its own broker's
  rate in force on the booking date (or the original row's terms when
  that broker has none — say so), `sharePercent` set, `overridden false`.
- **Amounts** (`commissions.amounts.ts`): a row's estimate is B14a's
  figure × `sharePercent / 100`, in cents, rounded once at the end. Pin:
  profit $10,000, fee 10%, both brokers at 30%, split 60/40 → $1,620 and
  $1,080. Every existing row has `sharePercent 100`, so nothing moves.
- Every change writes a `CommissionChange` (`TRANSFER` or `SPLIT`) per
  affected commission, with before/after (recipient, percentage, fee,
  share), the trip, the reason = the transfer's note or decision note
  (or "Transferred by <name>" when neither was given), `effectiveDate` =
  today — in the transfer's transaction.
- Later edits to a split row's share go through B14a's override (`EDIT` +
  reason); the service refuses a set of live broker rows on a trip whose
  shares exceed 100 (400). The Commissions page shows "60% share".

## 4. The client stays (Q8)

- A transfer **never** changes `client.assignedBrokerId`.
- `reassignClient: true` (only accepted from a caller holding
  `CLIENTS · ASSIGN` — 403 otherwise) reassigns the trip's client to the
  receiving broker **through `ClientsService`'s existing assign path**, in
  the same transaction, with its own client audit/timeline entry. The
  transfer row records `clientReassigned`.
- Nothing else about clients changes; the existing client reassign stays
  where it is.

## 5. Screens

- **Trip detail, header menu:**
  - holder of `TRIPS · ASSIGN`: **"Transfer trip"** → dialog: receiving
    broker (`BrokerPicker`, excluding the current one), note (optional),
    "Commission" — Follow the trip (default) / Keep with <original> /
    Split (only with `COMMISSIONS · EDIT`; rows of broker + share %, the
    total shown must be 100 before submit — validation only, the amounts
    come from the API afterwards), "Also reassign <client> to <broker>
    permanently" (only with `CLIENTS · ASSIGN`, unticked) — then a
    `ConfirmDialog` summarising.
  - a broker with `TRIPS · EDIT` and no `ASSIGN`: **"Request transfer"**
    → broker picker + note (required). While a request is pending the trip
    shows a banner "Transfer to Dana requested by Sam — waiting for
    approval" with Withdraw (requester) or Approve / Decline (approver,
    opening the transfer dialog pre-filled).
- **Trips list**: a "Transfer requests" tab (URL state, `local: true` tab
  id) listing pending requests for approvers and one's own for brokers,
  with the same actions; card view below `lg`.
- The trip edit form's broker field stays as it is (it already hides
  without `ASSIGN` and omits the field from the payload).
- The trip's commission card shows each broker row's share.

## Tests (vitest)

- `transfer()` is the only writer of `assignedBrokerId` on an existing
  trip: grep test or a spy over update/PATCH/approve paths.
- Direct transfer: same broker → 400; completed/cancelled → 400; closes a
  pending request as CANCELLED; notifications to receiver and previous
  broker, not the actor.
- Request: note required; ASSIGN holder → 400; second pending → 409;
  approve after the trip moved → 409 + CANCELLED; decline needs a note;
  withdraw by someone else → 403; approvers notified, requester told the
  decision; archiving the trip cancels it.
- Commission FOLLOW: recipient and terms re-copied from the receiver's
  rate on the booking date; no rate → terms kept + warning; overridden
  keeps terms; PAID untouched; hand-raised and agent rows untouched.
- KEEP; SPLIT needs `COMMISSIONS · EDIT`, shares must sum to 100,
  distinct live brokers; the 60/40 amounts; shares over 100 refused on a
  later edit.
- `CommissionChange` rows for TRANSFER / SPLIT with before/after.
- Client never moves unless `reassignClient` with `CLIENTS · ASSIGN`;
  without it → 403.
- Broker reach after transfer: the previous broker gets 404 on the trip,
  still sees a KEEP commission on their list.

## Postman — not yours (Claude, in the final Postman pass)

Do not touch `Backend/postman/`. Kept so the final pass knows what to cover:
Folder **Trips** (or a new **Trip Transfers** folder after it, placed with
`place_folder()`): direct transfer (each commission mode), request,
approve, decline, withdraw, list; errors — 400 (same broker, missing note,
shares ≠ 100), 403 (split without `COMMISSIONS · EDIT`, client reassign
without `CLIENTS · ASSIGN`, withdraw by another), 409 (second pending,
moved since requested). Work on a **probe trip and probe brokers the folder
creates itself**, transfer the trip back and archive the probes in a
`Teardown` request; never move a seeded trip. Do not run builders or
Newman.

## Docs — not yours (Claude, in review)

Do **not** edit any `.md` file (AGENTS.md, docs/, HANDOFF, the tracker, the checklist, reply-to-ari). Kept so the review knows what to write:
- `AGENTS.md`:
  - "**A trip changes broker in one place**" (B14b, 3 Dec 2026):
    `TripsService.transfer()`; a holder of `TRIPS · ASSIGN` transfers
    directly, anyone else with `TRIPS · EDIT` requests with a note; the
    automatic broker commission follows by default (re-copied from the
    receiver's rate on the booking date), can be kept or split
    (`COMMISSIONS · EDIT`), never touches hand-raised or agent rows; the
    client never moves unless asked (`CLIENTS · ASSIGN`).
  - `TripTransfer` beside notifications: four audit columns, no archive
    trail, closed by status.
  - The notification list: the two new kinds and who receives them.
- `reply-to-ari.txt` is **not** yours to edit, but list in the report any
  change to the Q18 event list (section 3) this batch makes, so Claude
  updates it.
- `docs/MODULE_FEATURE_STATUS.md`: Trips, Commissions, Clients,
  Notifications.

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

Write `docs/codex-reports/feedback-b14b-trip-transfer.txt` **as you go** — one line per finished item, so a stop part-way leaves a record. Keep it under 80 lines; give a three-line summary in chat.

1. Per item: done / partly / not done, and any mismatch with the code or this brief.
2. Decisions you made that this brief did not settle.
3. Every code path that wrote `assignedBrokerId` before, and what it calls now.
4. The notification events added (kind, recipients, when).
5. Check results as counts (tests, pages built). **No** command output, file list, migration SQL or `git status` — Claude reads the diff.
6. One line: nothing committed, migration not applied, no database or `.env` touched.
