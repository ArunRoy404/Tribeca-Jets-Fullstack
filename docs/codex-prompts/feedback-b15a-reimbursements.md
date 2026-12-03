# Codex prompt — Feedback B15a: referral-agent expense reimbursements

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

**Prerequisite: B12a and B13 are built** (the Accountant guard; the
`EXPENSES` module and the third `openVouched` caller, whose pattern this
batch repeats). Independent of B14. Read their briefs first.

---

## What this batch is

Ari's additional request A3 of 2 Dec
(`reviews/Tribeca_Jets_CRM_Additional_Developer_Notes.pdf`). B15 is split
in two: **B15a (this brief)** is reimbursements; **B15b** is Ask AI.

> **A3** "Add a reimbursement feature to the referral agent portal for
> approved business-related expenses, including client meetings,
> marketing, entertainment and networking.
> - Submission fields: expense date, category, amount, description and
>   business purpose, receipt attachment (PDF, JPG or PNG), and related
>   client or booking if applicable.
> - Notify Admin when a request is submitted. Admin can approve, decline
>   or request additional information.
> - Allow referral agents to track their requests: Pending, More
>   Information Required, Approved, Declined or Paid.
> - Record approved reimbursements separately from referral commissions in
>   the Accounting module; track payment date and amount.
> - Maintain a reimbursement history showing status changes, the
>   authorizing Admin, timestamps and any approval or decline notes."

| # | Item |
|---|---|
| 1 | `REIMBURSEMENTS` permission module — agents submit and see their own; the desk approves and pays |
| 2 | Submit, edit while open, withdraw — from the portal |
| 3 | Decide: approve (optionally a lower amount), decline, ask for more information; the agent answers and resubmits |
| 4 | Pay: date, amount, method, reference |
| 5 | History: every status change with who, when and the note — shown to the desk and to the agent |
| 6 | Accounting: a separate movement kind in Transactions; a figure in Reports — never mixed with commissions |
| 7 | Notifications both ways; the bell in the portal |

**Decisions taken for Ari (stated in `reply-to-ari.txt` §2):**

- Categories: **Client meeting, Marketing, Entertainment, Networking,
  Other** (Other needs a short description of the category). A fixed list
  — a new category is a one-line change.
- **No amount limit or monthly cap.** Every request is approved by a
  person.
- The receipt is **required**.
- "Related client or booking" is **one of the agent's own referrals**
  (optional). An agent cannot see the desk's clients or trips, so they
  pick from what they submitted; the desk then sees the referral's client
  and trip.
- The approver may approve **a lower amount** than requested, never a
  higher one, with a note. Paid = one payment of the approved amount.
- Reimbursements are **company overhead, not trip money**: they reduce no
  trip's profit or net profit. Reports shows them on their own line, by
  payment date.
- Decision notes are **visible to the agent** (A3: "approval or decline
  notes" in the history the agent tracks). There is no desk-only note in
  this batch.

Plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan" → B15. **One
migration.**

Do **not** read AGENTS.md in full — it is long and every batch paid for it. Read only the sections named here (search by heading), plus any section a file you change points you to. Most in play: **"The referral agent is a
partner, not staff"** (partner uploads forced PRIVATE, attachments
streamed through the record with `openVouched`, `partnerView` never
carries desk data, the portal at `/portal` with `portalNav.js`),
"Permissions are per person" (a new module is a catalogue line and a
decision per role), "A balance is summed — money in cents" and `money()`,
"A bill with a payment ledger is built from the shared settling pieces"
(reuse `common/dto/payments.ts`'s method/reference shapes and
`PaymentForm` where they fit), "A view over several modules reads each
through its owner" (Transactions), "Which date a money figure counts by",
"Every file export goes through `common/export/tabular.ts`", the
notification bullets, and "Five models are exempt" (one more here).

## What exists today (read it before changing it)

- Referrals (`modules/referrals/`): the agent submits from `/portal/submit`
  with attachments uploaded first (`POST /uploads/document`, forced
  `PRIVATE`, no owner, for a partner) and stored as URLs; the desk reads
  them through `GET /referrals/:id/attachments/:uploadId` →
  `UploadsService.openVouched()`; `assertAttachments` checks each file is
  one the submitter could read. `partnerView()` strips desk data.
- Portal: `components/portal/portalNav.js` (five entries),
  `PortalTopNav` renders the shared `TopNav` with
  `showNotifications={false}`.
- `REFERRAL_AGENT_GRANTS` (`access.roles.ts`): Referrals VIEW/CREATE and
  Commissions VIEW, both OWN.
- Transactions: `MovementKind` (`common/money/movements.ts`) has
  CLIENT_PAYMENT, OPERATOR_PAYMENT, COMMISSION; `TransactionsService`
  `permitted()` maps each kind to its module's `VIEW`.
- Notifications: `NotificationsService.notify(recipientIds, notice)`;
  links are app paths.

## Migration (one, hand-written, read before it ships)

1. Enums `ReimbursementCategory` (`CLIENT_MEETING`, `MARKETING`,
   `ENTERTAINMENT`, `NETWORKING`, `OTHER`) and `ReimbursementStatus`
   (`PENDING`, `INFO_REQUESTED`, `APPROVED`, `DECLINED`, `PAID`).
2. `reimbursements` (`Reimbursement`):
   - `reference int UNIQUE` autoincrement ("RMB-1001" on screen)
   - `agentId uuid NOT NULL` (FK users, Restrict)
   - `expenseDate date NOT NULL`, `category`, `categoryOther
     varchar(100) NULL` (required for OTHER — CHECK, as B11/B13 did),
     `amount numeric(12,2) NOT NULL`, `description varchar(500) NOT
     NULL`, `businessPurpose varchar(500) NOT NULL`
   - `receiptUploadId uuid NOT NULL` (FK uploads, Restrict)
   - `referralId uuid NULL` (FK referrals, SetNull)
   - `status ReimbursementStatus NOT NULL DEFAULT 'PENDING'`
   - `approvedAmount numeric(12,2) NULL`, `decidedAt timestamptz NULL`,
     `decidedById uuid NULL`
   - `paidAt date NULL`, `paidById uuid NULL`, `method PaymentMethod
     NULL`, `paymentReference varchar(100) NULL`
   - four audit columns, six archive columns
   - indexes `(agentId, status, deletedAt)`, `(status, deletedAt)`,
     `(paidAt)`
3. `reimbursement_events` (`ReimbursementEvent`), **append-only**:
   `reimbursementId` (FK, Restrict), `fromStatus` NULL, `toStatus`,
   `note varchar(1000) NULL`, `amount numeric(12,2) NULL` (the approved
   or paid amount when that is what changed), `createdAt`, `createdById`
   (SetNull). No update or archive columns — AGENTS' exempt list gains it
   with its reason (A3's history: written once, never edited; it is what
   the agent is shown).
4. `NotificationKind` `ADD VALUE 'REIMBURSEMENT_SUBMITTED'`, `ADD VALUE
   'REIMBURSEMENT_DECIDED'`, `ADD VALUE 'REIMBURSEMENT_PAID'`.

## 1. The `REIMBURSEMENTS` module

Catalogue: module `REIMBURSEMENTS`, label **"Reimbursements"**, section
"Finance", actions `VIEW`, `CREATE`, `APPROVE`, `PAY`, `ARCHIVE`,
`EXPORT`, `actionLabels: { CREATE: 'Submit expenses', APPROVE: 'Approve /
decline', PAY: 'Record payments' }`.

| Role | Reach | Defaults | Optional |
|---|---|---|---|
| Admin | ALL | everything except `CREATE` | — |
| Referral Agent | OWN | `VIEW, CREATE` | — |
| Broker, Assistant, Accountant | locked | — | — |

`CREATE` is locked for every staff role: a reimbursement is an agent's
own claim. Admin's `ARCHIVE` is for the desk's Archived tab (restore a
withdrawn request); an agent withdraws their own open request through its
own route (below), not through `ARCHIVE`. No grant migration (a new
power).

**Scope**, in the service: reach ALL → every row; a partner (`isPartner`)
→ `agentId = me`; anything else → none. 404 for a row out of scope.

## 2. Submit, edit, withdraw (the agent)

Controller **not** `@StaffOnly()` (agents use it), not
`@OpenToAccountant()`.

- `POST /reimbursements` (`CREATE`) — `expenseDate` (`calendarDate`, not
  in the future), `category`, `categoryOther` (OTHER only — 400 sent
  otherwise, 400 missing for OTHER), `amount` (`money()`, > 0),
  `description`, `businessPurpose`, `receiptUrl` (`uploadUrl`, required),
  `referralId?`.
  - The receipt must be a file **the caller could read** (their own
    upload — `UploadsService.findOne`, as `assertAttachments` does) and
    its stored content type must be `application/pdf`, `image/jpeg` or
    `image/png` (A3: "PDF, JPG or PNG") → 400 "Attach the receipt as a
    PDF, JPG or PNG" otherwise. Store `receiptUploadId`.
  - `referralId` must be **the agent's own**, live referral
    (`ReferralsService.subjectRef`-style owner check, 400 otherwise).
  - Writes the row (PENDING) and a `ReimbursementEvent` (null →
    PENDING) in one transaction; audit `reimbursement.submitted`
    (reference, amount, category — never the description).
  - Notifies every active holder of `REIMBURSEMENTS · APPROVE`
    (`REIMBURSEMENT_SUBMITTED`, "Sam Lee submitted RMB-1004 — $420.00,
    Client meeting", link `/dashboard/reimbursements/<id>`).
- `PATCH /reimbursements/:id` — the **agent who owns it**, only while
  PENDING or INFO_REQUESTED (400 otherwise, naming the status). Update
  schema written field by field (no `.partial()`); same checks as create.
  Optional `response` (≤ 1000) — the agent's answer to a request for
  information. If the row was INFO_REQUESTED, the edit **resubmits it**:
  status → PENDING, an event (INFO_REQUESTED → PENDING, note = the
  response), approvers notified again ("RMB-1004 was updated"). An edit
  while PENDING writes an event only when `response` is sent (note) —
  otherwise the audit row covers it.
- `POST /reimbursements/:id/withdraw` — the owning agent, while PENDING or
  INFO_REQUESTED: archives the row (`archiveData`), event (→ withdrawn is
  not a status: write `toStatus` = current status and note "Withdrawn by
  the agent"; say so in a comment), audit. A withdrawn request is gone
  from the agent's list (as their withdrawn referrals are) and sits in
  the desk's Archived tab.
- The desk cannot edit an agent's figures. Ever. It decides.

## 3. Decide (the desk)

All need `REIMBURSEMENTS · APPROVE`, a live row, and the status named:

- `POST /reimbursements/:id/approve` — from PENDING. `{ approvedAmount?,
  note? }`: `approvedAmount` defaults to `amount`, may be lower (then
  **`note` is required** — the agent must be told why), never higher
  (400). Sets `approvedAmount`, `decidedAt`, `decidedById`.
- `POST /reimbursements/:id/decline` — from PENDING or INFO_REQUESTED.
  `{ note }` required.
- `POST /reimbursements/:id/request-info` — from PENDING. `{ note }`
  required ("Please attach the itemised bill").
- `POST /reimbursements/:id/reopen` — from DECLINED back to PENDING, `{
  note }` required (a mistaken decline is undone on the record, not
  erased).

Each writes its `ReimbursementEvent` (from, to, note, amount) and an audit
row in one transaction, and notifies the agent
(`REIMBURSEMENT_DECIDED`, link `/portal/expenses/<id>`, the note in the
body). Status changes are **conditional updates** (`updateMany where
status = expected`), so two approvers clicking at once decide once.

## 4. Pay

`POST /reimbursements/:id/pay` (`REIMBURSEMENTS · PAY`) — from APPROVED.
`{ paidAt, method, paymentReference? }` (`paidAt` a `calendarDate`, not in
the future; `method` the shared `PaymentMethod` — reuse the payment DTO
pieces in `common/dto/payments.ts`). The amount paid is the
`approvedAmount` (shown, not typed). Event (APPROVED → PAID, amount),
audit, `REIMBURSEMENT_PAID` to the agent. Undoing a payment:
`POST /reimbursements/:id/unpay` (`PAY`, `{ note }` required) → back to
APPROVED, clearing the payment columns, with its event — the history keeps
both.

## 5. History (A3)

`GET /reimbursements/:id` returns the row and its events (oldest first):
status from → to, note, amount, **who** (name only), when. The desk sees
everything. **`partnerView`** for the agent: every field they submitted,
status, approved amount, payment date, method and reference, the events
with notes — and the actor shown as **"Tribeca Jets"** for desk actions
(the agent is told a decision, not which staff member made it; A3's
"authorizing Admin" is for the desk view). Never the desk's audit
metadata, never another agent's row.

## 6. Accounting (A3: "separately from referral commissions")

- **Transactions**: `MovementKind.REIMBURSEMENT` (OUT), built by
  `ReimbursementsService.movements` / `movementTotals` exactly as
  Commissions builds its own: live PAID rows by `paidAt`, amount =
  `approvedAmount`, document `RMB-1004`, counterparty `PAYEE` = the
  agent, `trip` = the referral's trip when there is one, else null.
  `permitted()` maps it to `REIMBURSEMENTS · VIEW`; the kind filter, the
  export and the totals include it. A kind the caller may not see is
  never read (AGENTS).
- **Reports**: summary gains `reimbursementsPaid` — paid rows by
  `paidAt` in the window (the cash rule: money that moved, by the day it
  moved) — on its own line, beside but **not inside** commissions or
  profit; in the export. Hidden without `REIMBURSEMENTS · VIEW`.
- **Commissions** are untouched; the Commission Center in the portal does
  not show reimbursements, and the portal dashboard shows them as their
  own tile (below).

## 7. Screens

**Portal** (`portalNav.js` gains **"Expenses"** → `/portal/expenses`, its
title in `TITLES`):

- `/portal/expenses`: the agent's requests — reference, date, category,
  amount, approved amount, status (`StatusBadge`: Pending / More
  information required / Approved / Declined / Paid), paid date. Status
  filter (URL state), pager, card view below `lg`. "Submit expense"
  button.
- `/portal/expenses/new` and the edit form: expense date, category
  (`CommonSelect`; "Other" reveals a required description), amount,
  description, business purpose (both `CommonInput` textarea, required),
  receipt (`FileUpload`, one file, accept PDF/JPG/PNG — the server
  checks), "Related referral (optional)" (a picker over the agent's own
  referrals — a thin `RecordPicker` wrapper on `GET /referrals`, which is
  already scoped to them). When the request is INFO_REQUESTED, the form
  opens with the desk's note at the top and a "Your response" field.
- `/portal/expenses/[id]`: details, the receipt (opens through the
  vouched route — `ImagePreview` for an image, a download chip for a
  PDF), and the history timeline (the events).
- Portal dashboard: a tile "Expenses awaiting decision" and "Reimbursed
  this year" (the API's own stats route, `GET /reimbursements/stats`,
  scoped — no client arithmetic).
- **The bell in the portal**: `PortalTopNav` passes `showNotifications`
  (true); the popover's "View all" link is hidden for a partner (there is
  no portal notifications page) — make it an optional prop on the shared
  popover, default unchanged (AGENTS: shared changes are additive).

**Desk** — Finance → **"Reimbursements"** (`/dashboard/reimbursements`,
`ModuleGate` `REIMBURSEMENTS · VIEW`, nav item naming its module):

- Tabs by status (Pending first — the default, omitted from the URL),
  All, Archived. Filters: agent (`ReferralAgentPicker`, `variant="filter"`),
  category, expense-date range, search (reference, description, agent
  name). Tiles: pending count and amount, approved-unpaid amount, paid
  this month. Card view below `lg`. Export (`EXPORT`) through
  `tabular.ts`.
- Detail page `/dashboard/reimbursements/[id]`: everything the agent sent,
  the receipt, the referral (with its client and trip links when the desk
  may see them), the history with names, and the action buttons the
  caller holds (Approve — with an amount field defaulting to the request
  and a note, required when lower; Request information; Decline; Reopen;
  Record payment — `PaymentForm`-style; Undo payment). Every decision
  through `ConfirmDialog`.
- Leads & Agents → the agent's page: a "Reimbursements" list for that
  agent (the same API with `agentId`), with `VIEW`.

## Tests (vitest)

- Catalogue/roles: CREATE only for the agent; staff roles and the
  Accountant locked; partner 404 on another agent's row.
- Create: receipt must be the caller's own and PDF/JPG/PNG (a WebP or a
  DOCX → 400); OTHER needs `categoryOther`; future date → 400; referral
  must be theirs.
- Edit only while PENDING / INFO_REQUESTED; editing INFO_REQUESTED
  resubmits, writes the event, notifies approvers.
- Approve lower without a note → 400; higher → 400; decline / request-info
  need notes; reopen from DECLINED; illegal transitions → 400; concurrent
  approve decides once.
- Pay from APPROVED only; unpay back to APPROVED; events kept.
- Every transition writes exactly one event and notifies the right
  person; `partnerView` shows "Tribeca Jets" as the actor and no desk
  fields.
- The vouched receipt read returns the uploaded bytes to the desk; 404 to
  another agent.
- Transactions: REIMBURSEMENT movements by `paidAt`, hidden without
  `VIEW`; Reports `reimbursementsPaid` by `paidAt`, not in profit or
  commissions.
- `ReimbursementEvent` is never updated or deleted by the module.

## Postman — not yours (Claude, in the final Postman pass)

Do not touch `Backend/postman/`. Kept so the final pass knows what to cover:
New folder **Reimbursements** on `builder_common`, placed with
`place_folder()`: the seed's referral agent (`agent@example.com`)
uploads a fixture receipt and
submits; the desk requests info; the agent responds; the desk approves a
lower amount with a note, pays, unpays; list, stats, detail, receipt
bytes, Transactions with `kind=REIMBURSEMENT`. Errors: 400 (wrong file
type, OTHER without description, lower without note, wrong status), 403
(a broker submitting, an agent approving), 404 (another agent's row).
Teardown: unpay, decline, archive the probe. Do not run builders or
Newman.

## Docs — not yours (Claude, in review)

Do **not** edit any `.md` file (AGENTS.md, docs/, HANDOFF, the tracker, the checklist, reply-to-ari). Kept so the review knows what to write:
- `AGENTS.md`:
  - "The referral agent is a partner": the agent's fifth permission
    (`REIMBURSEMENTS` VIEW/CREATE, OWN) and **the fourth `openVouched`
    caller** (reimbursement receipts, with the "filed on a file its filer
    could read" check).
  - "Five models are exempt": `ReimbursementEvent`, with its reason.
  - A short paragraph: "A reimbursement is company overhead, not trip
    money (A3, 3 Dec 2026): its own movement kind in Transactions, its
    own line in Reports by payment date; it never reduces a trip's
    profit and never appears among commissions."
  - The notification list: the three new kinds.
- `docs/MODULES.md`: a new module entry.
- `docs/MODULE_FEATURE_STATUS.md`: Reimbursements; Transactions, Reports,
  Referral Portal, Leads & Agents, Notifications.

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

Write `docs/codex-reports/feedback-b15a-reimbursements.txt` **as you go** — one line per finished item, so a stop part-way leaves a record. Keep it under 80 lines; give a three-line summary in chat.

1. Per item: done / partly / not done, and any mismatch with the code or this brief.
2. Decisions you made that this brief did not settle.
3. The status machine as implemented (every transition, its route, its permission).
4. The notification events added (kind, recipients, when).
5. Check results as counts (tests, pages built). **No** command output, file list, migration SQL or `git status` — Claude reads the diff.
6. One line: nothing committed, migration not applied, no database or `.env` touched.
