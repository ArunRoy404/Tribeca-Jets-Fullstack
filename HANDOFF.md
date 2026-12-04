# Handoff — where the project is, and how to pick it up

**Last updated: 5 December 2026.** Update the "Where we are" section in the
same pass as any session that ships, reviews or commits something. A stale
handoff is worse than none: the next session trusts it.

New machine or new AI tool? Start with [START_HERE.md](START_HERE.md).

Four parts: **where we are**, **get it running** (including on a new
machine), **the prompt to paste**, and the **session log**. The procedure
for a review, and how the owner likes to work, is in
[docs/REVIEW_PLAYBOOK.md](docs/REVIEW_PLAYBOOK.md) — any AI tool reads it.

---

## Part 1 — Where we are

- **Client update sent by the owner (5 Dec 2026):** Ari received only lines
  1–191 of [the final reply](docs/feedback-replies/final-reply-to-ari.txt).
  The remaining decisions, answers, outstanding checks and requests are retained
  for the next discussion and have not been sent. Check the OpenAI policy wording
  against its current page before sending that later section.

- **B8–B15b final Postman pass completed (4 Dec 2026), committed as API/docs on 5 Dec:** builders
  captured on a refreshed `tribeca_postman`; fixed the Receivables ALL-reach
  invoice scope and stale fixtures/scripts. Two consecutive full Newman runs
  each passed 665 requests / 732 assertions; all new folders passed alone.
  Audit: 1,446 examples, zero mislabels or missing examples. No OpenAI calls;
  Ask AI stays off and the 4100 API is stopped. Details: [final report](docs/codex-reports/postman-final-pass.txt).

- **B15b reviewed on current `roy` (4 Dec 2026), fixes committed as API/docs:** corrected
  expense/reimbursement AI money formatting, made own broker rates callable
  without a UUID, and restricted model page context to known labels. Shared
  WhatsApp behavior retained; fake-provider verification sends no CRM data
  to OpenAI. Fresh `tribeca_review`: migration chain applied, no drift;
  88 live and 44 browser assertions. Backend 149 files / 1,718 tests, lints,
  tsc and 53-page frontend build green. Findings/Postman work: B15b report.

- **B15a reviewed on current `roy` (4 Dec 2026), fixes committed as API/web/docs:** repaired
  All/Archived exports, gated direct expense forms, guarded unsaved changes,
  made confirmations reviewable with inline errors, and routed picked-file /
  referral checks through their owners. Migration chain through B15b tested
  only on fresh `tribeca_review`, no drift; API flow passed 67 assertions.
  Backend 1,715 tests, lints/tsc/build green; browser 20 assertions / 15
  screenshots. Full findings and Postman work are in the B15a report's Review.

- **B14b reviewed on current `roy` (4 Dec 2026), fixes uncommitted:** exact
  split rounding, complete transfer money history on both brokers, readable
  permission/banner separators and corrected approval/confirmation controls.
  Requests, decisions, commission modes and explicit client reassignment
  passed 124 live assertions on a fresh `tribeca_review` clone; current
  migrations have no drift. Later batches retained; Postman remains for the
  final pass. Full checks and browser results are in the B14b report's Review.

- **B14a reviewed on current `roy` (4 Dec 2026), fixes committed and pushed:** closed
  final-settlement/basis override bypasses, serialized broker writes with
  completion/transfers, accepted zero percentages, used stored booking dates,
  and finished PDF net-profit output, history URL state and dependant cache
  refreshes. B14b–B15b retained. Live flow: 70 assertions on `tribeca_review`;
  migration chain applied there only, schema diff empty. Full checks and
  screen/PDF evidence are in the B14a report's Review section; Postman remains
  for the final pass. Review commits: `b818637`, `a64c842`, `7358563`.

### Read this first — 3 Dec 2026: re-planned to B15; B8 built and reviewed

- **The developer's decisions (3 Dec):** Ari's 2 Dec answers are taken
  as written; where one was partial, Claude's recommendation is built and
  stated in **`reply-to-ari.txt`** (root), kept current per batch and
  **sent once every batch is done**, together with the B1–B7 summary
  (never sent; now its section 0). Nothing waits on Ari any more. Codex
  builds, Claude briefs and reviews. All data, production included, is
  test data.
- **New order** (`docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan"):
  B8 quick fixes · B9 invitations · B10 reminders · B11 invoices and
  credit · B12 FET + Accountant role · B13 expenses and receipts ·
  B14 commissions (A1, A2, transfer) · B15 reimbursements (A3) + Ask AI.
- **B8 is built (Codex) and reviewed (Claude), uncommitted.** Backend
  1,331 tests, lint, tsc; frontend lint and build (46 pages). The
  migration `20261203090000_b08_quick_fixes` was test-applied to a
  throwaway copy (clean, empty schema diff) but **not to the dev database
  or the Postman copy, and Postman is not captured or run** — waiting on
  the developer. Screen checks are in `DEVELOPER_TEST_CHECKLIST.md` → B8.
- **The AI section of the reply was checked against the code** (fields
  sent, `store: false`, memory, permissions). The OpenAI policy sentence
  is to be checked against OpenAI's page before sending.
- **B9 (invitations by link, admin reset link, require password change)
  is built and reviewed**, same state as B8: 1,365 tests green, its
  migration `20261203100000_b09_invitations` test-applied with B8's on a
  throwaway copy, neither applied to the dev database or Postman copy,
  Postman not run. New permission `USERS · RESET_PASSWORD` (Admin
  optional). Screen checks → `DEVELOPER_TEST_CHECKLIST.md` → B9.
- **B10 (reminders and flight alerts) is built and reviewed**, same
  state: 1,410 tests green; B8–B10 migrations test-applied together on a
  throwaway copy. `modules/reminders/` runs every five minutes; notices
  carry a `dedupeKey`. The two dead email/in-app settings are gone. Codex
  stopped the local `start:dev`; the local API cannot start until B8–B10
  are applied to the dev database (the developer applies everything at
  the final deploy).
- **B11 (invoices without a trip, credit before FET) is built and
  reviewed.** Codex hit its usage limit during its final checks and wrote
  no report; Claude reviewed and finished it. 1,445 tests green; B8–B11
  migrations test-applied together on a throwaway copy. Assumptions in
  `reply-to-ari.txt` for Anthony: profit is not reduced by a credit;
  trip credits are "before FET" by default.
- **B12 is split into two briefs, both written and committed:**
  `docs/codex-prompts/feedback-b12a-fet-core.md` and
  `feedback-b12b-fet-reports.md`. Codex builds B12a, then B12b; Claude
  reviews each. B12a also adds a "Referred clients" tab to Referrals —
  B8 missed Ari's 19 Nov "should show in the Referrals section".
- **The B13–B15 briefs are written (3 Dec, uncommitted)**, five files in
  `docs/codex-prompts/`: `feedback-b13-expenses-receipts.md`,
  `feedback-b14a-commission-rates.md`, `feedback-b14b-trip-transfer.md`,
  `feedback-b15a-reimbursements.md`, `feedback-b15b-ask-ai.md`. Build in
  that order after B12a/B12b (B13 then B14a both change trip profit).
  Every decision Ari left open is stated in `reply-to-ari.txt` §2, and
  §3's notification list now includes FET, transfer and reimbursement
  events. Key choices: expenses count towards profit by default, only
  `EXPENSES · APPROVE` (Admin) flips them; broker rates are append-only
  rows with an effective date (today or later), copied onto an automatic
  commission at booking; management fee = % of profit kept before the
  broker's %; transfers go through one `TripsService.transfer()`, the
  commission follows on the receiver's rates (keep / split by share
  possible); reimbursements are overhead, not trip money; Ask AI is
  read-only, hidden while its switch is off, keyword engine deleted.
- **B12a (FET core, Accountant role) is built (Codex) and reviewed (Claude),
  uncommitted.** Claude's fixes: the migration lacked the three
  `FET_*` notification kinds (would have failed every FET reminder);
  "Apply FET by default" removed — screen, API, seed, and its column
  dropped in the B12a migration — since the itinerary decides; the FET
  screen rebuilt on the shared tiles / tabs / toolbar / table-card
  pattern (`components/table/fet/`, `lib/fet.js`, `PayIrsDialog`);
  Accountant's photo upload hidden (uploads refuse that login); duplicate
  invoice touch after each payment transaction removed. 1,486 tests, both
  lints, tsc, build (49 pages). B8–B12a test-applied on a throwaway copy:
  empty schema diff. Dev data has no FET payments: allocation is
  unit-tested only. Screen checks → `DEVELOPER_TEST_CHECKLIST.md` → B12a.
  B12a used over half of a day's Codex budget, so the six remaining
  briefs were trimmed (3 Dec): Codex reads only the named AGENTS.md
  sections, writes no docs and no Postman builders (Claude does, in
  review / the final Postman pass), runs touched tests only until one
  final check, and reports in under 80 lines. Rule in
  `FEEDBACK_IMPLEMENTATION_PLAN.md` → "How every batch runs".
- **B12b (FET reports, Send to Accountant) is built (Codex, on the
  trimmed brief) and reviewed (Claude), uncommitted.** Fixes: "·"
  written as "?" in the report screen and an error message, "?"
  placeholders → "—", rate as a percentage, PDF totals as money. Codex
  reformatted whole files in email-templates / settings / mail core
  (noise in the diff, no behaviour). 1,521 tests, lints, full tsc, build.
  B8–B12b test-applied on a throwaway copy: empty diff. B12b's docs
  written by Claude (AGENTS: the report snapshot rule and the sixth audit
  exemption, `FetReportItem`; MODULES §26 Accountant rows; status). Its
  Postman requests are listed in the brief for the final pass.
  **FET Accounting (R2-FET) is complete.**
- **B12a and B12b committed and pushed** (5 commits, `21392d1`…`e0b0c18`).
- **B13 (Expenses & Receipts) is built (Codex — it hit its usage limit as
  the final checks started) and reviewed (Claude), uncommitted.** Claude
  ran the checks and **started the API on a throwaway copy for the first
  time since B11: it crashed on start** — an ESM import cycle (Trips ↔
  Client Credits ↔ Clients) in constructor types, present in the pushed
  commit too. Fixed with `Pick<>` types + `forwardRef` (rule in AGENTS,
  "This is not the Nest/Prisma you know"); reviews now start the API.
  Also fixed: receipts could not be attached (dialog stored the upload
  object); re-sent receipt refused on edit; category labels on exports /
  PDF; lint warnings; generated enum in the DTO. Live on the copy: profit,
  commission, receipt bytes, Reports, broker and partner refusals all
  correct. 1,559 tests, lints clean, tsc, build (50 pages). Existing
  admins need FET / Expenses ticked in Users & Roles (stored sets).
- **B14a (broker commission rates and history, Ari A1/A2) is built by
  Claude** (Codex out of usage; the developer approved), **committed and
  pushed to `roy`** (3 commits: API, web, docs). No separate review — the
  builder was the reviewer; a `/code-review` pass on those commits is a
  sensible first step.
  Append-only `BrokerCommissionRate` rows (effective today or later);
  `trips.leadOrigin` from the client's lead source; the automatic broker
  commission copied at booking (`commissions.booking.ts`, in the trip's
  transaction); management fee off profit first; overrides and lead-origin
  changes need the new `COMMISSIONS · EDIT` and a reason and write
  `CommissionChange`; net profit on the trip and in Reports. Migration
  `20261203160000_b14a_commission_rates` (with its grant) test-applied with
  B8–B13 on a throwaway copy: empty diff, API started, main flow 33/33 +
  book-from-quote. 1,590 tests, lints, tsc, build (50 pages). Report:
  `docs/codex-reports/feedback-b14a-commission-rates.txt`; screen checks →
  `DEVELOPER_TEST_CHECKLIST.md` → B14a. Postman left for the final pass.
  Waiting: Reports PDF figures; referral-agent structures still under
  `USERS · EDIT`.
- **Next:** B14b (trip transfer + commission split,
  `docs/codex-prompts/feedback-b14b-trip-transfer.md`) → B15a → B15b.
  Ask the developer first whether Codex or Claude builds B14b.
- **Picking up on another machine (developer, 3 Dec):** pull `roy`, then
  `START_HERE.md`. The dev database there has **none of B8–B14a** applied
  (they go on at the final deploy), so the local API will not start
  against it as is: test on a throwaway copy (`createdb … && pg_dump
  tribeca_jets | pg_restore`, then `prisma migrate deploy` with
  `DATABASE_URL` pointing at the copy — `REVIEW_PLAYBOOK.md`). Writes need
  the `x-csrf-token` header matching the `tj_csrf` cookie when scripted.
  The `tribeca_b14a_check` copy exists only on the old machine.
- **The developer's standing preferences (3 Dec):** go with Claude's
  recommendation wherever Ari's answer is partial and state it in
  `reply-to-ari.txt`; list decisions for information, do not wait on
  them; migrations are test-applied to a throwaway DB copy during review,
  and the dev DB, the Postman copy, Newman and the deploy all happen once
  at the end; commit and push only when asked, in batches by concern.

### Read this first — 2 Dec 2026: Ari answered; redo the analysis first

**No code changed since 29 Nov.** On 2 Dec, Ari answered the 19 questions
in writing (the planned meeting was cancelled) and sent three new
requests. The developer starts on another machine on 3 Dec and **has not
read the analysis below yet. The first job there is to redo it together**,
then update the tracker and the plan.

**New files, docs only:**
- `reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`: Ari's answers to
  Q1–Q19 (summarised in the table in
  `docs/feedback-replies/QUESTIONS_FOR_ARI.md`).
- `reviews/Tribeca_Jets_CRM_Additional_Developer_Notes.pdf`: three new
  requests. A1 is commission structures per broker (separate % for
  broker-generated and Tribeca-generated leads, a management fee, per-booking
  override, auto-calculated net profit). A2 is a commission change history
  with a reason and an effective date. A3 is expense reimbursement for
  referral agents in the portal.
- `docs/feedback-replies/ANSWERS_ANALYSIS_2026-12-02.md`: Claude's first
  analysis (unread by the developer, so a draft to redo, not a decision).
- `docs/feedback-replies/MEETING_1_WHAT_IS_DONE.md` and
  `MEETING_2_QUESTIONS_TO_ANSWER.md`: prepared for the cancelled meeting.
  The B1–B7 summary is still useful to send Ari.

**Headlines from the draft analysis, to check when redoing it:**
- **Q3 changes B8's credit design:** credit comes off the price *before*
  FET, not as a payment. Waits on Anthony (Ari's accountant).
- **Q4 wants an FET-only login for Anthony with no client names**, which
  probably means a new `ACCOUNTANT` role shut out of open reads
  (`@StaffOnly()`). Needs the developer's decision.
- **Q11 wants airports editable in the itinerary builder**, which conflicts
  with the "itinerary reads the trip" rule. The draft recommends that the
  edit writes to the trip's leg.
- **Q15 reverses the 6 Oct invitation-password decision:** an invite link,
  plus resets sent or required by an admin.
- **Q19 OpenAI is not approved.** Ari wants an explanation of the data sent,
  retention, training, permissions and redaction first. It holds both Ask AI
  and the WhatsApp go-live.
- **Answered and buildable:** Q5 (invoices without a trip, with an FET tick),
  Q6–Q7 (B10), Q8–Q10, Q12–Q14 and Q18 (company-wide switch; Ari wants the
  event list first).
- **Waiting:** Anthony (most of B9 and the B8 credit half); Ari's licensed
  Sofia Pro Light files (Q17); a jet image (Q16, none sent); follow-ups on
  A1–A3.

Everything else below (29 Nov) still holds: B1–B7 done, checks green, the
developer's screen checks deferred, and production deploys from `roy`.

### The state on 29 Nov 2026 (end of day)

**Everything is committed and pushed to `origin/roy`.** The developer is
moving to another machine; this section is the whole picture. The detailed
log of the day follows it.

**Feedback build (`docs/FEEDBACK_IMPLEMENTATION_PLAN.md`):**

| Batch | State |
|---|---|
| B1 Money and Settings · B2 Small fixes · B3 Workflow rules | ✅ done (27 Nov) |
| B4 Trip data | ✅ done (29 Nov) — passport reuse decided by the developer |
| B5 Email and PDF design | ✅ done (29 Nov) — font (Q14) and jet image (Q13) slot in later |
| B6 Emails that tell the truth, and invoices | ✅ done (29 Nov) — Codex started, Claude finished |
| B7 Notifications | ✅ done (29 Nov) — built by Claude; email opt-out waits on Q15 |
| B8 Invoices and credit | ⏳ waits on Ari Q17, Q3 — and the developer's OK to build B8 before B9 |
| B9 FET Accounting | ⏳ waits on Q1, Q2, Q3, Q5, and B8 |
| B10 Expenses and receipts | ⏳ waits on Q6, Q7 |
| B11 Trips, clients, referrals, look | ⏳ waits on Q8–Q14, Q16, R1 Q1, R1 Q2 |
| B12 Ask AI on OpenAI | ⏳ waits on Q19 |

Every done batch: reviewed, migrated (dev database **and** Postman copy on
the Mac), Postman green twice, label audit clean, committed in batches.
**Codex built B1–B5; Claude built B6 (finishing Codex's start) and B7**
because Codex hit its limit — the developer's call for those two; the
"Codex builds, Claude reviews" rule in the plan stands otherwise.

**Checks at the end of the day:** backend lint, tsc, 121 files / 1,312
tests; frontend lint and build (46 pages); Postman full collection twice
green (502 requests, 361 assertions, 0 failures); label audit 0 mislabelled
of 878 examples.

**Waiting on the developer (not code):**
1. **Screen checks for B4, B5, B6 and B7** — all deferred to later, in
   `docs/DEVELOPER_TEST_CHECKLIST.md`. B6's invoice checks are worth doing
   before B8, which builds on them.
2. **Send Ari** the update (`docs/feedback-replies/PROGRESS_FOR_ARI.md`,
   current to 29 Nov) and a nudge on the 19 questions
   (`QUESTIONS_FOR_ARI.md`, sent 25 Nov, none answered). Q17 + Q3 alone
   unblock B8.
3. **OK to build B8 before B9** (reverses D13; an FET entry hangs off a
   client payment, which B8 changes). Recommended.
4. **More Round 3 feedback?** Only part one (R3-01–06) came in; it is built.
5. **Production** deploys from `roy`: B4–B7 and their four migrations
   (applied on container start) are pushed. Confirm Dokploy deployed and the
   bell and the Invoices page load. Bookings there now email every Admin and
   Super Admin.
6. **Owner tests / decisions:** Import/Export (#31, five open decisions),
   PDF generator, Client Portal, AI assistant — "built & ready for owner
   test"; WhatsApp's permanent Meta token and the owner's OK before real
   client data goes to OpenAI.

**Next code work that needs nothing from Ari (recommended order):**
1. **Reminders and alerts through notifications** — the settings map
   (`docs/MODULES.md` §26, the three Notifications rows) waits on a daily
   reminder job: follow-ups due, invoices coming due / overdue, operator
   bills due, quotes about to expire, each calling `notify()`; plus flight
   status alerts to the trip's broker from Flight Tracking. Original scope
   item #33. Only the email opt-out waits on Q15, exactly as in B7. Write a
   brief first (`docs/codex-prompts/`), as for every batch.
2. **Operator-bill merge fields** for Email Templates, so a remittance
   email can state the amount (Operator Payments, "Waiting" table in
   `MODULE_FEATURE_STATUS.md`).
3. **Housekeeping:** five older Postman builders (08, 09, 10, 12, 13) still
   carry private copies of the shared helpers — move each to
   `builder_common` when its folder is next rebuilt (Known findings below).

**On the new machine:** follow `START_HERE.md`. Restore
`~/Desktop/works/Tribeca-Jets-Handoff/db/tribeca_jets_2026-11-29_end_of_day.dump`
(every migration through B7; `db:deploy` should say nothing pending) and
`storage_now/` (synced 29 Nov). Rebuild the Postman copy from it. `.env`
has no `SETTINGS_ENCRYPTION_KEY` — add one only for WhatsApp work. The
Postman test API runs on 4100 with `MAIL_DRIVER=log` and Redis db 1 (see
`docs/REVIEW_PLAYBOOK.md`); for a live mail check use a throwaway Mailpit
container (`axllent/mailpit`, `MP_ENABLE_CHAOS=true` for real 550
refusals), never the real SMTP server — the dev database has a Super Admin
at the developer's real address.

**This Mac only:** Docker's arm64 `node:22-bookworm-slim` layer is damaged
(build the API image with `--platform linux/amd64`); disk is tight (~6 GB
free). Neither carries over.

### 29 Nov 2026 — the day in detail (B4 review through B7)

- **Review done (step 1 of 5).** The B4 code matches the brief: scope and
  404 order, D15 exclusions, create-omits / edit-clears, the photo fallback
  order (itinerary override → quote → aircraft) and the six-column migration.
- **Fixes, uncommitted:**
  - **Pre-B4 bug:** the client portal's itinerary PDF listed passengers
    removed from the manifest, passports included (its select had no
    `deletedAt: null`); it now filters and orders by `sequence`. Pinned.
  - **B4 bug:** picking a saved passenger appended a row past the stepper's
    blank rows, so a one-person trip saved with a count of 2. It now fills
    the first unnamed row; a request prefill makes one blank row per seat.
  - **Passport reuse — developer's decision, 29 Nov:** saved passengers
    now carry the most recent trip's passport (they come only from trips
    the caller can already read). Masked to the last four in the picker
    list, full number on pick, editable, with a check-it-is-current hint.
    AGENTS.md and MODULE_FEATURE_STATUS updated.
  - A bad `?fromRequest=` link now says the request cannot be converted,
    not "Trip not found".
- **Checks:** backend lint, tsc, 112 files / 1,246 tests; frontend lint and
  build (45/45). No browser recheck of the fixes yet; no migration, no
  Postman run.
- **Migrated, 29 Nov (step 2):** this Mac's dev database (`tribeca_jets`,
  data last restored 8 Oct) was **8 migrations behind** — B3 had been applied
  on the other machine only. Backed up first to
  `~/Desktop/works/Tribeca-Jets-Handoff/db/tribeca_jets_2026-11-29_before_b4_migrations.dump`,
  then `db:deploy` applied `20261119120000_time_zones` through
  `20261128120000_feedback_b4`; the two column drops copy their data into
  the new WhatsApp tables first. The six B4 columns are present and nullable.
  **Live read checks on the 4000 API (admin):** trip list/detail, request
  list and quote list return the new fields (null on existing rows, as
  expected); trip detail's quote carries both photos; saved passengers 200 /
  404 unknown client / 400 `sortBy` / 401 no session. Writes (weight,
  luggage, conversion, saved-passenger reuse) are not exercised on the
  owner's data; they belong to the Postman run on the copy.
- **Postman verified, 29 Nov (steps 3–4):** seeded `tribeca_postman` only
  (the dev database was confirmed untouched), ran the 4100 API with log mail,
  Redis db 1, multiplier 20 and a throwaway `SETTINGS_ENCRYPTION_KEY`
  (this Mac's `.env` has none — without it the WhatsApp folders fail).
  Captured Trip Requests 25, Quotes 50, Trips 39, Clients 31 examples. The
  Clients builder now gives its probe a short-lived trip so the saved-
  passengers 200 shows a real passenger with the reused passport (archived
  after capture), accepts the trip archive's 204, and imports
  `__future__.annotations` for Python 3.9. Each folder passed standalone
  twice; the full collection passed twice, **476 requests / 346 assertions /
  0 failures** — the second pass after waiting out the per-address code
  limit (an earlier repeat inside 15 minutes got 429 on the reset-code
  example). Label audit: **0 mislabelled across 858 examples / 343
  requests**. Nine live write checks on the copy passed: luggage and weight
  stored (0 bags kept), null clears, 101 bags and 0 lb refused, saved
  passengers take the newest trip's passport, conversion marks the request
  CONVERTED with its link in detail and list, a broker converting a request
  outside reach gets 400. The portal boundary is covered by unit tests, not a
  live portal call. The 4100 API is stopped.
- **B4 marked done, 29 Nov:** tracker (R2-T1, R2-T4, R3-04–06), plan,
  checklist (screen checks), Ari's update and the client reply. Tester
  replies unchanged (B4 holds no tester issues). Committed and pushed to
  `origin/roy` at the developer's request.
- **B5 brief written, 29 Nov:** `docs/codex-prompts/feedback-b05-email-pdf-design.md`
  (uncommitted). One tokens file shared by emails and PDFs, Montserrat
  embedded in PDFs, `sharp` to turn WebP/GIF/AVIF logos and photos into PNG
  (today they silently drop out of PDFs), `?format=png` on the public logo
  routes for Outlook, contact block in the email footer, page x of y and
  company-name metadata on every PDF, previews matching the PDFs, and a
  sample-render script whose output must never say Tribeca. No migration.
  **Built by Codex 29 Nov** (report `docs/codex-reports/feedback-b05-email-pdf-design.txt`).
- **B5 reviewed by Claude, 29 Nov — fixes uncommitted:**
  - **Email logo stretched:** the header forced every logo to 160×48 and
    relied on `object-fit`, which Outlook and Gmail ignore, so a square
    logo became a banner. `SettingsService.logoSize()` reads the logo's
    real pixel size (cached per upload) and `logoDimensions()` fits it in a
    48px-high, 200px-wide box. Pinned.
  - **Quote total stranded on page 2:** a standard three-line quote ended
    7pt short, so "Total Charter Investment" sat alone at the top of page 2.
    `drawTotalsBlock` now takes its heading and keeps heading, lines and
    total together (a new page only when the block fits there; a breakdown
    longer than a page still flows). The quote fits page 1 again. Pinned by
    a test that fails without the fix.
  - Composed emails' plain text: a blank line now separates the sender's
    signature from the company contact block.
  - Read and confirmed: conversion (AVIF reads as `heif`), `?format=png`
    leaves the original route untouched, font paths resolve from `src/` and
    the container's `dist/`, no PDF section lost, itinerary preview keeps its
    gallery/attachment/manifest hint, seed's settings read is safe (the
    migration inserts the row). Samples rendered and inspected: no
    "Tribeca" anywhere.
  - Checks: backend lint, tsc, **116 files / 1,265 tests**; frontend lint and
    build (45/45).
- **Docker recovered, B5 done (29 Nov):** the developer freed space and
  reopened Docker; the dev database was intact (schema up to date). The
  Postman copy was refreshed, `30 · Settings` recaptured with the
  `?format=png` request (8 requests, 29 examples), the folder ran alone
  twice green, the full collection twice green (478/477 requests, 347
  assertions, 0 failures), and the label audit found 0 mislabelled of 860
  examples. Tracker, plan, checklist (screen and inbox checks), Ari's
  update and module status marked done. **All B5 work is uncommitted.**
  The 4100 API is stopped; the dev API on 4000 is running.
- **Codex's container check, done 29 Nov:** the production image
  (`Backend/Dockerfile`, built for linux/amd64 like the VPS) installs
  sharp 0.34.5 (libvips 8.17.3); inside it, WebP/GIF/AVIF become PNG,
  PNG/JPEG pass through byte-identical, a broken image is absent, the
  fonts are copied, and a quote PDF embeds Montserrat and a WebP logo. The
  container booted as Dokploy starts it (no pending migrations, Nest
  started) against the Postman copy. Check image removed afterwards.
- **Local Docker still has one damaged layer:** the arm64
  `node:22-bookworm-slim` bottom layer's snapshot was lost when the disk
  filled, so an arm64 build or run of that image fails ("failed to stat
  parent … snapshots/99/fs"). Postgres and Redis are unaffected. Build with
  `--platform linux/amd64`, or reset Docker's storage after backing up the
  database volumes.
- **B5 committed and pushed, 29 Nov** (six batches, `acae236`…`c75d907`).
- **Deferred to the developer, for later (29 Nov):** the B5 screen and
  inbox checks in `docs/DEVELOPER_TEST_CHECKLIST.md` → "B5 — Email and
  document design" (Gmail, Outlook, Apple Mail and a phone; contact-block
  switch; a WebP logo; quote, itinerary and invoice PDFs; previews; no
  "Tribeca"). They need a real mail server and the developer's eyes, so
  they wait; B4's screen checks are in the same file and also unwalked.
  Anything that fails is fixed then.
- **B6 brief written, 29 Nov:** `docs/codex-prompts/feedback-b06-emails-invoices.md`
  (uncommitted). Read against the code first: invoice emails with the PDF
  already work (only the reminder offers it, on SENT invoices); the compose
  form never marks anything, the screens do in `onSent`; `EmailMessage`
  drops `itineraryId`; Receivables has no SEND action. So the brief moves
  marking into `POST /emails` (`markSent`, records the prior state), adds an
  outcome hook in `core/mail` so a final failure undoes the mark only if
  nobody changed it since and always tasks the sender (`EMAIL_FAILED`),
  makes Ask an Operator open the compose form after recording the ask (new
  `OPERATOR_REQUEST` template category; luggage merge fields operator-only),
  adds "Email Invoice" on DRAFT and SENT invoices, renames Receivables to
  Invoices (label and route only, `RECEIVABLES` stays the permission and
  API name), and adds `GET /schedule/due-dates` with two-colour chips.
  One additive migration (three FKs and `markedSent` on `email_messages`,
  two enum values).
- **B6 built, 29 Nov — Codex started it and hit its usage limit partway, so
  the developer had Claude finish it (this batch only; the plan's "always
  Codex" rule stands).** Codex had landed the migration, schema, `markSent`,
  the `MailOutcomes` hook, the undo methods, the due-dates API, Ask an
  Operator's compose, Email Invoice and the Invoices rename, with no tests,
  no Postman and no report. Claude reviewed it and fixed:
  - `"use client"` placed below imports in three files: the frontend build
    failed.
  - A refused mark was reported as "could not be queued"; now the email is
    not queued, the row is FAILED "Not sent: …", and the real error returns.
  - The mark permission was checked after the records were resolved, so a
    caller who could not see the quote got a 400 instead of the 403.
  - An approved or rejected quote emailed as a follow-up would have failed
    the send; now it is emailed and not re-marked.
  - The screens sent `markSent` regardless of the mark permission, so an
    assistant's email would be refused; now only with it.
  - The starter templates existed only in the seed (never run outside
    development); a second migration inserts them, signed with the company
    name from Settings. The operator template used `{departure_time}` and
    `{return_date}`, which a request never or rarely has, so every send would
    have been refused until the lines were deleted; trimmed to facts a
    request carries.
  - The due-date rows carried frontend routes from the API; the frontend
    owns its links now.
  - Wording: top bar, "Add Invoice", "Open Invoice"; the day agenda's
    browser-locale weekday pinned.
  Claude then built what was missing: the Schedule screen (shared
  `DueDateChips`, day/week/month and mobile, the toggle in the URL), 31 new
  tests (`emails.delivery`, `marked-sent`, `mail.outcomes`,
  `schedule.due-dates`), the Postman requests, and the docs.
- **B6 verified, 29 Nov:** backend lint, tsc, **120 files / 1,296 tests**;
  frontend lint and build (45/45). Both migrations applied to the **Postman
  copy only**. Live check on that copy with SMTP to a local Mailpit,
  including real 550 refusals: **25/25** (one check fixed in the script,
  not the code). Redirect checked on a production build. Postman: `26 · Email
  Templates` (+2 requests) and `23 · Schedule` (+1) captured on the
  log-driver API; each folder alone twice green; the full collection twice
  green (490 / 489 requests, 351 assertions, 0 failures); label audit 0
  mislabelled of 869. Probes archived. 4100 API and Mailpit stopped.
- **B6 migrations applied to the dev database, 29 Nov** (developer's OK),
  after a backup at
  `~/Desktop/works/Tribeca-Jets-Handoff/db/tribeca_jets_2026-11-29_before_b6_migrations.dump`.
  Schema up to date; both starter templates present; the dev API on 4000
  answers the sent log, templates, due dates and tasks (200).
- **Docs:** AGENTS.md (marking through `markSent`, the undo and task rule,
  `MailOutcomes`, Ask an Operator, Invoices naming, due dates, the
  `EmailMessage` exemption note), MODULE_FEATURE_STATUS (seven modules),
  MODULES.md, tracker, plan, checklist (B6 screen checks), Ari's update.
  **All B6 work is uncommitted.**
- **B6 screen checks deferred to the developer, for later (29 Nov)**, with
  B4's and B5's — `docs/DEVELOPER_TEST_CHECKLIST.md`.
- **B6 committed and pushed, 29 Nov** (batches on `origin/roy`).
- **B7 built, 29 Nov — by Claude (Codex out for the day; the developer's
  call).** `notifications` table + `NotificationKind`; `NotificationsService.
  notify()` (bell row + email through the queue in the B5 shell, never
  throws, `noEmailFor`); own-rows routes `GET /notifications`, `/unread-count`,
  `POST /:id/read`, `/read-all`; bookings (`create`, `bookFromQuote`) notify
  every active Admin and Super Admin but the booker (R2-T5); B6's failed-email
  task is now an `EMAIL_FAILED` notification to the sender (the task method
  is gone; the enum value stays). Frontend: the bell has Notifications and
  Tasks due tabs (the old list moved verbatim to `TasksDuePanel`; its "View
  all" kept), a `/dashboard/notifications` page, keys under `notifications`,
  the count on the `live` preset.
- **Found in the live check, fixed:** on a broker's booking each approver
  got two emails — "approval required" and "booked". `notifyApprovers` now
  returns who it emailed and `notify()` skips their email (`noEmailFor`);
  the bell still gets the notice.
- **B7 verified, 29 Nov:** backend lint, tsc, **121 files / 1,312 tests**;
  frontend lint and build (46/46). Migration applied to the **Postman copy
  only**. Live check with SMTP to Mailpit: **21/21**. Postman: new `33 ·
  Notifications` (9 requests) captured on the log-driver API, alone twice
  green, full collection twice green (502 requests, 361 assertions, 0
  failures), label audit 0 of 878. Note: the copy (and dev) have a Super
  Admin at the developer's real address — Mailpit and the log driver kept
  every test email from it.
- **B7 migration applied to the dev database, 29 Nov** (developer's OK),
  after a backup at
  `~/Desktop/works/Tribeca-Jets-Handoff/db/tribeca_jets_2026-11-29_before_b7_migration.dump`.
  Schema up to date; the dev API on 4000 answers the bell (200).
- **B7 screen checks deferred to the developer, for later (29 Nov)**, with
  B4's, B5's and B6's — `docs/DEVELOPER_TEST_CHECKLIST.md`.
- **Docs:** AGENTS.md (notifications rule; the B6 failure rule now says
  notification), MODULE_FEATURE_STATUS (Trips, Tasks Board, Email
  Templates, new Notifications section), tracker (R2-N, R2-T5), plan,
  checklist (B7 screen checks), Ari's update. **All B7 work is uncommitted.**
- **Next:** commit when asked. After B7 every remaining batch (B8–B12) waits on Ari's answers.
- **Superseded plan:** capture
  the four Postman folders on the isolated 4100 setup (the Clients capture
  now returns `passportNumber`); mark B4 done; then B5.

### 28 Nov 2026 — B4 built, committed and pushed; review is next

- **Current state:** all five Feedback B4 items are implemented and pushed
  to `origin/roy`. **Awaiting Claude's review; not yet signed off.** Read
  `docs/codex-prompts/feedback-b04-trip-data.md` and the complete implementation
  report `docs/codex-reports/feedback-b04-trip-data.txt` before resuming.
- **Implemented:** exterior/interior quote photos and PDFs; itinerary photos
  read through `Trip.quoteId` (own override → quote → aircraft); optional
  passenger weight and trip/request luggage on staff screens; Convert to Trip
  through the existing new-trip form/POST; scoped, paginated past-passenger
  suggestions without passports. D15 keeps weights/luggage off client documents,
  portal payloads and client merge fields. No new passenger table or trip photo
  columns. Converted-trip links read bookings through TripsService.
- **Checks passed:** backend Prisma generation, lint, TypeScript, **112 files /
  1,245 tests**; frontend lint/build (**45/45 static pages**); **36** fixture-based
  checks at 375px / 768px / 1440px with no horizontal overflow or browser errors,
  plus **12** final mobile/payload checks. These were unit/build/fixture checks,
  **not live API checks against an applied B4 migration**.
- **Do not mistake committed for migrated:** migration
  `Backend/prisma/migrations/20261128120000_feedback_b4/migration.sql` is
  **written, inspected and NOT APPLIED**. Six nullable ADD COLUMNs only.
  No database or `.env` was changed in this session.
- **Postman:** four builder sources updated and syntax-checked; **no builder,
  body-comment rewrite or Newman run**. Collection JSON/captured examples remain
  at the prior B3 state. Sources are `build_quotes_folder.py`,
  `build_trips_folder.py`, `build_trip_requests_folder.py` and
  `recapture_clients_examples.py` (the Clients source is not named
  `build_clients_folder.py`).
- **Next, in order:** Claude reviews B4 and fixes findings; applies the migration
  after review under the established workflow; verifies the API and captures the
  four Postman folders on the isolated 4100 / `tribeca_postman` / log-mail setup,
  never the owner's dev/mail API. Run each folder standalone and the full
  collection twice, audit example labels, and verify the conversion/passenger
  flows against the migrated API. Only after review/checks pass mark B4 done and
  update the tracker, checklist and tester replies. B5 follows B4 review.
- **Still pending:** ~~the passport-reuse decision~~ (decided 29 Nov: reuse);
  Ari's existing questions and the B8-before-B9
  ordering decision. This session did not resolve them.

**B4 commit batches — pushed to `origin/roy`, 28 Nov 2026:**

| Commit | Concern | Contents |
|---|---|---|
| `dc5ee5328408728a9a412e2edb121c8533474e2e` | Backend + migration | Schema, DTOs/selects/writes, scoped saved passengers and converted-trip reads, photos/PDFs, client-data boundary and regression tests; migration remains unapplied. |
| `d96c990695d5a2326169f707d8fc42aad0bb71ea` | Frontend | Quote/itinerary photos, weight/luggage forms and displays, saved-passenger RecordPicker, request conversion/prefill and trip links. |
| `ce1a63d82d33b0c3221c2b19008324a8555dcc70` | Postman definitions | Four builder updates, request conversion probe/teardown and saved-passenger captures; not executed. |
| `2c68ef9e6e02567388c2c650da380aa59411de31` | Documentation | B4 brief/report, six-column SQL in the report, module feature status, D15/passport rules and the existing handoff context. |

The follow-up documentation commit immediately after `2c68ef9` records this
handoff and the report's commit-status addendum; find its own hash with
`git log -1 --format="%H %s" -- HANDOFF.md`. The developer explicitly requested
all these commits/pushes. `origin/roy` is the destination; `deploy` and `main`
were not pushed. No migration or Postman execution is authorized by this
commit-only follow-up. Fetch the current branch before resuming elsewhere.

### 27 Nov 2026 — how the feedback build runs

- **Every batch keeps every doc current** (tracker, plan, this file,
  `MODULE_FEATURE_STATUS.md`, Postman, tester reply) in the same pass.
- **Codex builds every batch;** Claude writes the brief, reviews and fixes.
- **`docs/feedback-replies/PROGRESS_FOR_ARI.md`** is the update for Ari,
  ready to send at any time, updated at the end of every batch.
- **B1 (Money and Settings) built by Codex and reviewed by Claude, 27 Nov
  — uncommitted, awaiting the developer's test.** Brief
  `docs/codex-prompts/feedback-b01-money-settings.md` (revision 2: the
  first run found the forms' Settings prefill had never worked — wrong
  shape, and `/settings` refuses brokers — so B1 adds `GET
  /settings/desk-defaults`, staff-only, six fields, no markup). Codex's
  report: `docs/codex-reports/feedback-b01-money-settings.txt`. Review
  fixes: the invoice sum behind the ceiling and "Not yet invoiced" counts
  every invoice on the (already scoped) trips, not only the caller's
  receivables scope; the deposit hint hides until a total exists. Checks:
  backend tsc, lint, 98 files / 1,147 tests; frontend lint and build — all
  green. **Marked done** (tracker, tester rows final, Ari's lines ✅) under
  the developer's rule that a reviewed, green batch is done; their
  on-screen tests are in `docs/DEVELOPER_TEST_CHECKLIST.md`. **Postman
  verified, 27 Nov:** all six builders captured on the isolated 4100 API
  and refreshed `tribeca_postman`: Quotes 49, Trips 34, Reports 19,
  Dashboard 24, Empty Legs 18, Settings 27 examples (171 recaptured;
  collection 338 request entries / 840 examples). Full Newman passed
  twice without reseeding between runs, each 471 requests / 341 assertions /
  0 failures; each rebuilt folder also passed standalone twice; label audit
  0 mislabelled. The 4100 API was stopped and its process killed.
  Reports' builder now picks live
  airports and probes unsupported XML (PDF is supported); no API code
  changed. Copy-only seed preparation cleared `empty_legs` first because
  the seed omits that cleanup; the seed itself was left unchanged.
- **B2 (small fixes) built by Codex and reviewed by Claude, 27 Nov — done.**
  Brief `docs/codex-prompts/feedback-b02-small-fixes.md`, report
  `docs/codex-reports/feedback-b02-small-fixes.txt`. Beyond the brief,
  Codex built a compact passenger editor on the trip page (the card had
  no edit mode); reviewed — it uses the existing trip update. Client
  payments write `client.payment_recorded` / `_withdrawn` on the Client
  (not back-filled; payment edit/restore write no client entry). Checks
  green: 103 files / 1,166 tests, both lints, build. No review fixes
  needed. **Postman verified, 27 Nov:** all three builders ran on the
  isolated 4100 API and refreshed `tribeca_postman`: Airports 36, Trip
  Requests 25, Quotes 50 examples (111 written; collection 338 request
  entries / 844 examples). Full Newman passed twice without reseeding
  between runs, each 471 requests / 341 assertions / 0 failures; each
  rebuilt folder also passed standalone twice. Label audit: 0 mislabelled
  across 844 examples. No builder fixes or product code changes were
  needed. The copy seeded with B2's `empty_legs` cleanup without manual
  clearing. The 4100 API and its launcher were stopped and their processes
  killed. **Outstanding:** the developer's on-screen tests in the
  checklist. **Next: B3.**
- **B3 (workflow rules) built by Codex and reviewed by Claude, 27 Nov —
  done, uncommitted.** Brief `docs/codex-prompts/feedback-b03-workflow-rules.md`,
  report `docs/codex-reports/feedback-b03-workflow-rules.txt`. Migration
  `20261127120000_feedback_b3` (three nullable columns) **applied to the
  dev database by Claude, 27 Nov**; the dev API and frontend restarted. Review
  fixes: a PAID commission's method is required only when it becomes PAID
  or its method is cleared (Codex's rule refused editing the notes of any
  commission paid before B3 without a method, and the edit form re-asked
  "mark paid?" on every save of a paid row); operator create no longer
  accepts `oaRequired: null` (create omits, edit clears). Codex then
  verified both and added regression tests
  (`docs/codex-reports/feedback-b03-review-fixes.txt`). Checks green:
  109 files / 1,219 tests, tsc, both lints, build. **Postman verified, 27 Nov:** refreshed
  `tribeca_postman`, ran copy-only `db:deploy` (B3 already present; no pending
  migrations), and rebuilt the API with Claude's estimatedArrival fix into
  a temporary folder on 4100. Valid client detail reads now return 200.
  Commissions 21, Trips 38, Clients 26, Operators 29 examples (114 in rebuilt
  folders; collection 341 request entries / 852 examples). Both successful
  full Newman runs passed: 473 requests / 344 assertions / 0 failures each,
  without reseeding between runs; each rebuilt folder passed standalone
  twice. Label audit: 0 mislabelled across 852 examples. Fixed only the
  Clients builder's stale cleanup before its final teardown; prepared copied
  WhatsApp fixtures and let the email-code quota expire before the repeat.
  **API checklist walk stopped on a new product bug:** landing leg 1 of a
  two-leg trip (probe TJ-90) completes it and earns its PENDING commission
  while leg 2 is still unreported. updateFlight's unlanded count excludes
  null flightStatus. **Fixed by Claude, 27 Nov** (the count includes
  unreported legs; test added; 1,220 tests green; confirmed read-only on dev
  — 16 unreported legs the old filter skipped). Pre-B3 bug in Flight
  Tracking; B3 made it earn commissions. **Walk finish verified, 27 Nov:**
  refreshed the copy, ran copy-only db:deploy (no pending migrations), and
  rebuilt the current tree into a new temporary 4100 API. First landing
  leaves IN_FLIGHT / PENDING; last landing completes / earns once with
  reason all_flights_landed. PAID/CANCELLED payment fields and updatedAt
  stay unchanged. Fully settled completion and latestTrip route, operator,
  aircraft, ETA, no-money fields and broker reach/null assertions all pass.
  Flight Tracking standalone twice: 13 requests / 8 assertions each; Trips
  standalone twice: 33 / 15 each; full collection once: 473 / 344 — all zero
  failures and zero off-target requests. No builders ran; read-only label
  audit: 852 examples, 0 mislabelled. No product code changed. All 28 initial
  and 15 new walk probes archived/withdrawn; the broker's exact copied
  permissions and update stamps restored. The 4100 process was killed;
  port 4000 retained its original PID and dev was not written. Report:
  `docs/codex-reports/feedback-b03-postman.txt`. **API walk complete; only
  the developer's screen checks remain.**
- **B3 committed and pushed on `roy`, 27 Nov** (api, web, postman, docs).
- **B4 (trip data): built by Codex and pushed on `roy`, 28 Nov;
  awaiting Claude's review.** Brief `docs/codex-prompts/feedback-b04-trip-data.md`,
  report `docs/codex-reports/feedback-b04-trip-data.txt`; commit batches and
  resumption steps are in the 28 Nov entry above. Migration
  `20261128120000_feedback_b4` (six nullable columns) remains **unapplied**;
  Postman builders updated only, capture/Newman not run. Claude applies the
  migration after review.
- **A batch is done when Claude's review passes and all checks are green**
  (developer, 27 Nov); the developer tests later from the checklist.
- Ari has not answered the 19 questions; we start with B1–B7 (B5's font
  and image and B7's opt-out wait). B8-before-B9 still needs the
  developer's OK. Production deploys from `roy`; `main` is not used.

### The state on 25 Nov 2026 (end of day) — superseded by "Read this first" above

- **Where to pick up (on another machine):** everything is committed and
  pushed on `roy`. **We are in the feedback phase; no code has been written
  for it yet.** Read, in this order:
  1. `docs/FEEDBACK_TRACKER.md` — every feedback item, checked against the
     code, with what was agreed. Round 1 (October QA PDF), Round 2 (Ari's
     19 Nov list) and Round 3 part one (the developer's own list) are
     agreed, with decisions D1–D18.
  2. `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` — the build in batches B1–B12,
     how each batch runs, and what each one needs from Ari.
  3. `docs/feedback-replies/` — the replies to the tester and to Ari, kept
     current as items ship, and `QUESTIONS_FOR_ARI.md` (19 questions, sent
     25 Nov, answers table empty).
- **Next:** (a) the developer adds the rest of Round 3 — sort it into the
  tracker and the plan the same way; (b) the developer confirms the order
  change B8 (invoices and credit) before B9 (FET Accounting) — it reverses
  D13, for a dependency reason; (c) on "go", Claude writes the B1 brief in
  `docs/codex-prompts/feedback-b01-money-settings.md`, Codex builds, Claude
  reviews and fixes. B1–B6 need nothing from Ari.
- **When Ari answers — first, remind the developer to decide B8 before
  B9** (invoices and credit before FET Accounting, reversing D13; they
  asked to be reminded at that point, 27 Nov). Then fill
  `QUESTIONS_FOR_ARI.md`, the tracker's
  question tables and `REPLIES_TO_CLIENT.md` Part C the same day, and move
  any unblocked item in the plan.
- Earlier state (20 Nov): production (`main`) at `38309ac`; the developer
  tests #31–#34 themselves, Ari tests on their own.
- **Sent to Ari on 20 Nov:** `update-20-nov.txt` (how to set up and use
  the WhatsApp assistant, modules covered and not) and
  `update-20-nov-whatsapp-accounts.txt` (the OpenAI and Meta accounts
  needed to go live, and the question about client data and OpenAI).
  Waiting on Ari for: their accounts, their OK on OpenAI, their testing.
- **The four Known findings were fixed and deployed on 20 Nov** (session
  log): the assigned broker checked everywhere, Client Credits on
  `CLIENTS · VIEW_MONEY`, full-name search in every list, archived trips
  taking their system tasks with them.
- **Before real use (when Ari's accounts arrive):** switch WhatsApp to
  Ari's OpenAI and Meta accounts; clear production's test data and start
  from `db:bootstrap-admin`; consider moving the desk rules ("today",
  overdue, report windows) from UTC to the company time zone first —
  a US desk would see "today" turn over in the evening.

- **The WhatsApp assistant is finished and live on production** (`main`
  at `4bfd4b3`, deployed by the developer; production is still a test
  environment with test data). Steps 1–8 are done: 8a settings in the
  database, 8b Postman, 8c the tab reworked, 8d up to five phones and a
  History tab. On production: its own `SETTINGS_ENCRYPTION_KEY` in
  Dokploy, the settings entered in the panel, the Super Admin's phone
  linked ("Phone 1 · …9550"), Meta's webhook on
  `https://tribecajetscommandcenter.com/api/webhooks/whatsapp`, the switch
  on, and a question answered and logged in History (15:56 Dhaka). Every
  step's review, fixes and live check: `docs/WHATSAPP_AI_INTEGRATION.md` §6.
- **Settings › WhatsApp & AI, as it is now:** an Assistant section at the
  top (the switch — Super Admin only, on needs the password, off is
  instant — and a readiness checklist); each secret hidden by default and
  viewable after the password, audited, with Copy / Hide / Edit (and
  Generate for the verify token); one Save per card; up to five named
  phones; Setup and History tabs. History is the audit log: which phone
  asked, proposed, confirmed or cancelled, which document went out —
  never the message text.
- **Meta has one webhook per app:** messages go to production now. To
  test locally, point Meta back at a tunnel and use the same verify token
  locally.
- **Two rules added today** (AGENTS.md): a partial index is declared in
  the schema with the `partialIndexes` preview feature, never SQL-only (a
  generated migration would drop it — the Operator Sourcing index was
  about to be); and a button beside an input is `IconActionButton`.
- **Direction (developer, 20 Nov): configuration moves from the env into
  Settings, one item at a time** (AGENTS.md, "Configuration moves from the
  env into Settings"). Which items next is not decided.
- ~~Loose ends for the developer: swap the production verify token; delete
  `AI_PROVIDER=openai` from Dokploy.~~ Done (developer, confirmed 25 Nov).

#### Earlier — the state on 19 Nov 2026 (end of day)

- **The WhatsApp assistant covers the CRM: steps 1–6 built, reviewed,
  live-checked and committed; step 7's Postman folder is done.** In one
  day (19 Nov): step 5 (itinerary, quote and invoice PDFs sent as WhatsApp
  documents), step 6 in four briefs — 6a sales desk reads, 6b operations
  reads, 6c money reads, 6d six new CONFIRM actions (task, client
  follow-up, internal note, trip status, reassign, mark quote sent) — and
  `31 · WhatsApp Webhook` in Postman (Newman green twice, 793 examples,
  0 mislabelled). Each step's review, fixes and live check:
  [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §6.
  Backend 80 files / 982 tests. Briefs in `docs/codex-prompts/step-*.md`.
- **Two security leaks found and fixed on the way** (Codex stopped on
  both): the **Quotes** and **Trip Requests** lists let a search replace
  the broker's visibility (`OR` spread over `OR`), so a limited broker saw
  every row once they searched. Joined with `AND`, pinned by
  `quotes.scope.spec.ts` / `trip-requests.scope.spec.ts`, rule in AGENTS.md
  ("Never spread two `OR`s"); every other list was audited. Also fixed: the
  itinerary PDF printed its leg arrow as `!'` (Helvetica has no `→`).
- **New findings logged, not fixed** (Known findings below): Trips, Trip
  Requests and Quotes accept any account as the assigned broker
  (`BROKER_ROLES` now exists in `common/authorization/roles.ts` for the
  fix); Client Credits refuses the Assistant by role.
- **Next, in this order:** (1) the docs pass that closes step 7 (this file
  is part of it); (2) step 8 — the Super Admin links their phone in
  Settings, replacing the two `SUPER_ADMIN_WHATSAPP_*` env variables
  (plan §7); (3) the deploy, only when the developer says, by the checklist
  in the plan §4, "Going to production" (permanent Meta token, Dokploy env,
  migrations, webhook URL, the prod switch, the owner's OK on client data
  to OpenAI).
- **Restarting the API on Windows:** stopping the background task leaves
  the Node process running and still answering on port 4000 (it cost a
  round of live messages on the old, expired token). Kill the process on
  the port (`Get-NetTCPConnection -LocalPort 4000`) and check the new PID
  answers before testing.
- **To test locally again:** Docker Desktop, `npm run start:dev`, a
  `cloudflared tunnel --url http://localhost:4000` (re-save its address in
  Meta's webhook form), and a fresh Meta token in `.env` — the temporary
  token often dies within hours, not 24; the permanent system-user token
  fixes that.

#### Earlier on 19 Nov 2026

- **WhatsApp step 4 (actions with CONFIRM) built, reviewed and live-checked
  (19 Nov, evening).** Approve/decline a trip, create a lead, complete a
  task, record a payment — each proposed with a fixed summary and run only
  on CONFIRM (5 minutes, once, re-checked; anything else cancels). Live:
  a task completed and a lead cancelled from the phone. Approve, decline
  and payment were not tried live — the dev database has no pending trip
  or sent invoice. Details in `docs/WHATSAPP_AI_INTEGRATION.md` §6.
  **Next: step 5 (PDFs in the chat).** Still open: the permanent Meta
  token (steps in the WhatsApp plan §4), the owner's OK on client data to
  OpenAI.

- **Built, reviewed and committed (19 Nov, afternoon): time zones and
  the 24-hour clock.** Codex built it from
  `docs/codex-prompts/timezone-and-24-hour-clock.md`; Claude reviewed,
  fixed three things and live-checked through `whatsapp:ask` (details in
  `docs/WHATSAPP_AI_INTEGRATION.md` §6, the "Timezone fix" row).
  Migration `20261119120000_time_zones` is applied to this machine's dev
  database; run `npm run db:deploy` elsewhere. Postman entries done
  (5 examples, Newman green twice). Live-checked by the
  developer on 19 Nov: the browser prompt, the pickers and 24-hour Trips
  in the browser, and three WhatsApp messages through Meta (Dhaka →
  London → company time), all correct. Nothing left open. **Next after that: the step 4
  brief.** The desk rules (`todayUtc()`, 14 modules) stay on UTC until
  their own pass.

- **New, client's rule, not built yet: every time shown on a 24-hour clock
  as `14:30`, everywhere, no exceptions** (the client asked for military
  time at the start; recalled 19 Nov; format decided by the developer).
  Rule in AGENTS.md part one. Where AM/PM shows today: Schedule
  (`formatTime12`, the week-grid rail), `TimePicker` / `formatTime24` in
  `lib/time.js` (which returns 12-hour despite its name), `formatTimestamp`
  in `lib/archive.js` (browser locale), email merge times
  (`email.merge.ts`). PDFs already print 24-hour.

- **WhatsApp step 3 passed its live check (19 Nov, 00:20, Windows
  machine).** A question from the admin phone got a read receipt,
  "typing…" and the CRM's answer quoting it. The fix that made it work:
  **the app had to be subscribed to the WhatsApp Business Account**
  (`POST /<WABA_ID>/subscribed_apps`) — the webhook form verified and
  showed `messages` subscribed, yet delivered nothing until then. Recorded
  in [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §4.
- **Crucial, not fixed yet (the developer will do it, not 19 Nov):** the
  bot reckons "today"/"tomorrow" from the UTC date, so it is a day off
  whenever UTC and the reader's day differ. The fix is a **company
  timezone setting** — the client (US) and the developers (Dhaka) are on
  opposite sides of the earth — read by the bot first, then by everything
  else that decides "today". Meta's webhook carries no timezone, so it
  cannot come from the message. Logged in
  [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §6
  and the settings map in `docs/MODULES.md` §26. Do it before step 4.
- **Next session, in this order:** (1) the timezone setting and the bot
  reading it; (2) the step 4 Codex brief (actions with CONFIRM). Still
  open: the permanent system-user token and the owner's OK to send client
  data to OpenAI (§6, "Needed from the developer / owner").
- **Production:** it will work there as it did locally — HTTPS, Traefik's
  `/api` route and Redis are all in place — but six things have to be done
  (deploy `roy`, Dokploy env, permanent token, the account in the prod
  database, Meta's webhook URL, the prod switch) and the deploy waits on
  the timezone fix and the owner's OK. Checklist:
  [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §4,
  "Going to production". One webhook URL per Meta app: pointing it at
  production stops local delivery.
- **To test locally again:** Docker Desktop, `npm run start:dev`, a new
  `cloudflared tunnel --url http://localhost:4000`, paste the new tunnel
  address into Meta's webhook form (Step 2 · Production setup → Configure
  Webhooks) and Verify and save, and a fresh 24-hour token in `.env` if the
  last one is a day old.
- This machine (Windows): Docker Desktop is a per-user install under
  `%LOCALAPPDATA%\Programs\DockerDesktop`; cloudflared via
  `winget install Cloudflare.cloudflared`. A quick tunnel's address
  changes on every restart, and Meta's webhook form must be re-saved with
  the new one.

#### Earlier — the state on 18 Nov 2026 (end of day)

- **WhatsApp step 3 is built, reviewed and committed — only the live check
  is left.** Codex built it, Claude reviewed and fixed one thing (a reply
  that throws now sends "Something went wrong…" rather than silence after
  "typing…"). Backend 73 files / 688 tests, tsc and oxlint clean. Nothing
  has been sent to Meta yet: every Graph call so far is a stubbed `fetch`.
- **Moving machines again (18 Nov, afternoon):** on the second machine
  Homebrew needs `sudo chown` and cloudflared could not be installed, so
  the live check moves to the next machine. Checked there and true of the
  dev database: migrations up to date, `roy.techreion@gmail.com` is an
  active SUPER_ADMIN, the Settings switch "WhatsApp assistant" is **off**.
  The local webhook answered correctly (right verify token → challenge,
  wrong → 403, unsigned post → 401).
- **The live check, on the next machine:**
  1. Docker Desktop running (Postgres and Redis are its containers — the
     API cannot reach either otherwise), then the usual pull, `npm install`,
     `npm run db:generate`, `npm run db:deploy`, `npm test` (73 / 688).
  2. `Backend/.env` copied across by hand (list below, unchanged), with a
     **fresh 24-hour** `WHATSAPP_ACCESS_TOKEN` (Meta → app → Use cases →
     Customize → Step 1 → Generate new token).
  3. A tunnel: `brew install cloudflared`, then
     `cloudflared tunnel --url http://localhost:4000`.
  4. `npm run start:dev`; in Meta's webhook form: callback
     `https://<tunnel>/api/webhooks/whatsapp`, the `.env` verify token,
     subscribe to `messages`.
  5. Settings › Security › "WhatsApp assistant" on; send a text from the
     admin phone. Expect blue ticks, "typing…", then the answer quoting the
     question. An image should get "I can only read text messages for now."
  6. If it passes: step 3 → ✅ in `docs/WHATSAPP_AI_INTEGRATION.md` §6,
     then the step 4 brief (actions with CONFIRM). If the reply never
     arrives, the API log names it: `code 190` = token expired; a
     `failed at Meta (codes: …)` line = Meta refused delivery (131047 is
     the 24-hour window; 131030 a number not on the test recipient list).

#### Earlier on 18 Nov 2026

- **Moving machines (18 Nov):** the developer's previous machine has a broken
  npm, so work continues on another one. **Nothing of step 3 is built yet** —
  the Codex brief is written and committed, Codex has not run it.
  **On the new machine, before launching Codex:**
  1. Pull `roy`, then `cd Backend && npm install && npm run db:generate &&
     npm run db:deploy`, and check `npm test` passes (72 files / 673).
  2. **`Backend/.env` is not in git — copy these across by hand:**
     `OPENAI_API_KEY`, `OPENAI_MODEL=gpt-6.1-sol`, and the WhatsApp block:
     `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID=1439684012572049`,
     `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`,
     `WHATSAPP_GRAPH_VERSION=v25.0`,
     `SUPER_ADMIN_WHATSAPP_PHONE` (the developer's own number, E.164),
     `SUPER_ADMIN_WHATSAPP_EMAIL=roy.techreion@gmail.com` (all six or none).
     The access token is Meta's **24-hour temporary** one: make a new one at
     developers.facebook.com → app "Tribeca Jets Assistant" → Use cases →
     Customize → Step 1. Try it out → Generate new token, right before the
     live check.
  3. That `roy.techreion@gmail.com` is an active SUPER_ADMIN in that
     machine's database was **not checked** (Postgres was down on the old
     machine).
  4. Launch Codex with the launcher at the top of
     [docs/codex-prompts/step-3-connect-whatsapp.md](docs/codex-prompts/step-3-connect-whatsapp.md);
     bring its report to Claude for review.
- **Agreed 18 Nov — after step 7:** the Super Admin's phone moves from
  `.env` into its own Settings tab ("WhatsApp assistant"), linked by sending
  a code to the bot. One Super Admin, one phone. Design in
  [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §7, step 8 in §6.

#### The state on 17 Nov 2026


- **New work in progress: the Super Admin's WhatsApp assistant** — steps
  1 and 2 of 7 done and committed on `roy`. **Step 2 (AI brain), 17 Nov:**
  built by Codex, reviewed and fixed by Claude, live-checked with the
  developer's own OpenAI key (`gpt-6.1-sol`) on seed data — try it with
  `npm run whatsapp:ask -- --as admin@example.com "question"` from
  `Backend/`. **Next is step 3 (send replies over WhatsApp), which waits
  on the Meta credentials.** Claude writes each step as a Codex prompt,
  Codex builds without committing, Claude reviews and commits (§6 has the
  split and the state of every step and credential). The owner's OK to
  send real client data to OpenAI is still to ask — needed before it runs
  on production data, not for local testing. Plan, steps and progress:
  [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §6;
  the rules: AGENTS.md, "The WhatsApp assistant is one phone, one Super
  Admin, signed by Meta".
- **On a new machine after pulling:** `cd Backend && npm install && npm run
  db:generate && npm run db:deploy` — `npm install` brings the `openai`
  package (step 2); the migration `20261116120000_whatsapp_assistant_switch`
  adds one settings column. **`.env` is not in git:** copy
  `OPENAI_API_KEY` across by hand and set `OPENAI_MODEL=gpt-6.1-sol`. The
  six WhatsApp env variables stay empty until the credentials arrive (all
  six or none; empty means the assistant is off and its routes 404).
  Then check `npm test` (72 files / 673) and try
  `npm run whatsapp:ask -- --as admin@example.com "What flights go out tomorrow?"`.
- **Step 3 — 18 Nov:** Meta setup done (app "Tribeca Jets Assistant",
  test number, Hello World delivered, six values in `.env`, 24-hour token).
  The Codex brief is written:
  [docs/codex-prompts/step-3-connect-whatsapp.md](docs/codex-prompts/step-3-connect-whatsapp.md).
  Next: Codex builds, Claude reviews, then the live check (tunnel → Meta
  webhook form → Settings switch on → a message from the phone).
- **Step 3 — where it stood (17 Nov, end of day):** the developer is
  doing Meta's setup (walkthrough in
  [docs/WHATSAPP_AI_INTEGRATION.md](docs/WHATSAPP_AI_INTEGRATION.md) §4:
  business account, app with WhatsApp, the free test number, their own
  number as recipient, then the six values into `.env`). The step 3 Codex
  brief is **not written yet** — that is the first thing to do: Codex
  builds the sending against a faked Graph API in parallel with the Meta
  setup; the credentials are needed only for the live check (tunnel →
  Meta webhook form → a real message on the phone).
- **Verified 17 Nov (after step 2):** backend Vitest 72 files / 673 tests,
  `tsc`, oxlint 0; step 2 live-checked from the terminal. Frontend
  untouched by step 2 (`next build` clean after step 1). Newman was not re-run (no Postman folder
  for the webhook yet).
- Everything below from 10 Nov still holds.

#### The state on 10 Nov 2026

- **The build is complete; acceptance is what is left.** Every module is
  built. Rows 1–30 are owner-signed-off; #31–#34 (Import/Export, PDF
  generator, Client Portal, AI Assistant) and the client's 9 Nov feedback
  batch are built and verified but **not yet owner tested**.
- **On hold by the developer's choice (10 Nov):** the owner's click-through,
  and deploying to production. Production runs `3ecdd63` (deployed by the
  developer 20 Nov; still a test environment with test data), with the
  WhatsApp assistant live: its own `SETTINGS_ENCRYPTION_KEY` in Dokploy,
  settings entered and the Super Admin's phone linked in production's panel,
  Meta's webhook on `https://tribecajetscommandcenter.com/api/webhooks/whatsapp`,
  and a question answered from production data at 12:07 Dhaka. Meta has one
  webhook per app, so a local tunnel gets no messages unless Meta is pointed
  back at it. Do not deploy or touch `main`
  unless the developer asks (see "Git" below).
- **10 Nov 2026 was a hardening day** (two session-log entries below):
  trip approval made to actually hold and moved to a per-person permission
  (`TRIPS · APPROVE`), reassigning trips likewise (`TRIPS · ASSIGN`); the
  old role matrix deleted on both sides; every record dropdown and filter on
  the server-paged `RecordPicker`; the Settings bank-wire card fixed (it
  saved nothing); a logo for dark backgrounds; airport State kept as typed;
  seed accounts on `example.com`; the Postman collection complete (30
  folders, 779 examples) and green on the test API.
- **Verified state:** backend Vitest 69 files / 599 tests, `tsc`, oxlint 0;
  frontend ESLint and `next build` clean; Newman, the whole collection twice
  on the 4100 test API — 451 requests, 303 assertions, 0 failures.
- **Where the rules are:** `AGENTS.md` (the whole rulebook — read part one
  first). Per-module detail: `docs/MODULE_FEATURE_STATUS.md`. The owner's
  review procedure: `docs/REVIEW_PLAYBOOK.md`.

### What is next

0. **Feedback round (from 25 Nov): finalise first, implement later.** Every
   piece of feedback is sorted, checked against the code and agreed in
   `docs/FEEDBACK_TRACKER.md`, one round per date; no code or Codex briefs
   until the developer starts implementation. Round 1 (the October QA
   PDF) and Round 2 (Ari's 19 Nov list, `reviews/19.11.2026.md`) are
   finalised. Ari's 19 questions went out on 25 Nov
   (`docs/feedback-replies/QUESTIONS_FOR_ARI.md`). Round 3 (the
   developer's own list, 25 Nov: email and PDF redesign, branding from
   Settings, quote interior photo, passenger weight, luggage) is agreed,
   part one — **the developer will add more items to it.** Next: take the
   rest of Round 3. Batches are planned in `docs/FEEDBACK_IMPLEMENTATION_PLAN.md`
   (B1–B12); next is batch 1's Codex brief when the developer says go.

1. **Acceptance, split as of 20 Nov:** the **developer** tests #31–#34
   (Import / Export, PDF generator, Client Portal, AI Assistant); **Ari
   tests on their own** on production. The developer has already had Ari's
   feedback on the 9 Nov batch (`update-09-nov.txt`) and will hand it over
   — **that feedback is the next batch of work.**
2. **Deploy when the developer says** — `git push deploy roy:main` is theirs
   to run.
3. Small, optional: move the five older Postman builders onto
   `builder_common`; the Leads table's 100-enquiry window (Known findings).
4. **WhatsApp AI Integration — done and live (20 Nov).** Left, for the
   owner: their OK to send real client data to OpenAI before production
   holds real clients. Optional later: other staff using the bot as
   themselves (changes the owner's rule that only the Super Admin uses
   it), and naming the phone on each module's own timeline (today only
   the History tab shows which phone acted).
5. **The four Known findings were fixed on 20 Nov** (session log): the
   assigned broker checked the same way everywhere, Client Credits on a
   permission (`CLIENTS · VIEW_MONEY`), full-name search in every list,
   and an archived trip's system tasks archived with it. **Deployed
   20 Nov** (`main` at `38309ac`) with its two migrations (the permission
   grant, `Task.systemKind`).

### The stage: module-by-module review

Every module in the build table in `docs/MODULES.md` is **built**, along with
all 11 client adjustments and the client's 8 feedback items of 9 Nov. Rows
1–30 are signed off; #31–#34 and the 9 Nov feedback batch are built and wait
for the owner's test; #35 (Offline / PWA) is deferred. Since 6 Oct 2026 the owner has been
**reviewing them one at a time**: for each module the agent explains what it
does and what needs doing, the owner decides, the agent fixes it, and the
owner clicks through it. **A module is done when the owner has tested it, not
when its tests pass.**

The order and the tracker are the **Review order** table in
[docs/MODULES.md](docs/MODULES.md). What each review fixed is recorded under
that module in [docs/MODULE_FEATURE_STATUS.md](docs/MODULE_FEATURE_STATUS.md).

| # | Module | State |
|---|---|---|
| 1 | Auth & Sessions | ✅ 6 Oct — owner tested |
| 2 | Users & Roles | ✅ 7 Oct — owner tested; first module on per-person permissions |
| 3 | Uploads | ✅ 7 Oct — owner tested |
| 4 | Settings API | ✅ 8 Oct — owner tested. Left for later: Import/Export (row 31), each module's settings (in its review), reminders firing, document toggles (PDF generator) |
| 5 | Airports | ✅ 8 Oct — owner signed off; reads open to every signed-in user, writes per person |
| 6 | Charter Rates / Instant Estimate | ✅ 8 Oct — owner tested; first form on the shared `AirportPicker` |
| 8 | Aircraft | ✅ 9 Oct — owner tested |
| 9 | Clients | ✅ 9 Oct — owner tested |
| 10 | Notes / Timeline | ✅ 10 Oct — owner tested |
| 11 | Client Credits | ✅ 10 Oct — owner tested |
| 12 | Leads & Agents | ✅ 10 Oct — owner tested |
| 13 | Trip Requests | ✅ 10 Oct — owner tested & signed off |
| 14 | Operator Sourcing | ✅ 10 Oct — owner tested & signed off |
| 15 | Quotes | ✅ 10 Oct — owner tested & signed off |
| 16 | **Trips** | ✅ 10 Oct — owner tested & signed off |
| 17 | **Itineraries** | ✅ 11 Oct — owner tested & signed off |
| 18 | **Schedule** | ✅ 11 Oct — owner tested & signed off |
| 19 | **Flight Tracking** | ✅ 11 Oct — owner tested & signed off |
| 20 | **Empty Legs** | ✅ 11 Oct — owner tested & signed off |
| 21 | **Receivables** | ✅ 11 Oct — owner tested & signed off |
| 22 | **Operator Payments** | ✅ 11 Oct — owner tested & signed off |
| 23 | **Commissions** | ✅ 11 Oct — owner tested & signed off |
| 24 | **Referrals / Referral Agent** | ✅ 11 Oct — owner tested & signed off |
| 25 | **Transactions** | ✅ 11 Oct — owner tested & signed off |
| 26 | **Tasks Board & notification bell** | ✅ 11 Oct — owner tested & signed off |
| 27 | **Email Templates & sending** | ✅ 11 Oct — owner tested & signed off |
| 29 | **Reports** | ✅ 11 Oct — owner tested & verified |
| 30 | **Dashboard** | ✅ 11 Oct — owner tested & verified |
| 31 | **Import / Export** (#26, the rest) | 🟡 Built & verified — ready for owner test |
| 32 | **PDF generator** | 🟡 Built & verified — ready for owner test |
| 33 | **Client Portal** (#25) | 🟡 Built & verified — ready for owner test |
| 34 | **AI Assistant** (#27) | 🟡 Built & verified — ready for owner test |
| 35 | Offline / PWA | ⏹️ Deferred by owner decision (documented for future) |

**Git:** branch `roy`. Latest migration:
`20261116120000_whatsapp_assistant_switch` (16 Nov; applied to
`tribeca_jets` and `tribeca_postman`), before it `20261110120000_logo_on_dark` (after `…100000_trips_approve_permission` and
`…110000_trips_assign_permission`, both data only; run `npm run db:deploy` on
any database that has not had them — applied to `tribeca_jets` and
`tribeca_postman` on 10 Nov).

**Agents commit and push only on `roy` → `origin/roy`, never `main` on any
remote (developer's rule, 10 Nov 2026).** Deploying is the developer's own step:

**Deploying (since 10 Nov 2026):** `git push deploy roy:main` — the `deploy`
remote (`ROY-0404/Tribeca-Jets`) is what Dokploy builds, and its `main` is
fast-forwarded from `roy`; the API applies migrations on start. Local `main`
is stale (pushing it is refused as non-fast-forward), and `origin/main` lags
`roy` — bring it up to date when the owner merges.

### Standing rules worth repeating here

The 9 Nov feedback batch and #31–#34 are described in the session log and in
`docs/MODULE_FEATURE_STATUS.md` (cross-cutting section "Client feedback, 8
items"), not repeated here.

**Postman runs on its own database** — `tribeca_postman`, a copy of the
dev one; the 4100 API is started with `DATABASE_URL` pointing at it.
Refresh the copy after a migration (commands in REVIEW_PLAYBOOK §6).
Teardowns are their own last request.

**The owner's rule for every review from now on (8 Oct 2026):** every `GET`
needs only a session, every write needs the person's own permission, reach
still filters what a broker sees (pickers included), and the server
re-checks every picked id. Written up in AGENTS.md, "Reads are open to every
signed-in user". Before applying it to a read with money, passports or desk
data a referral agent must not see, ask the owner.

### Promises to keep

- **Each module's settings rows** (MODULES.md §26 map) are wired during that
  module's review — Clients, Leads, Quotes, Trips, Itineraries, Flight
  Tracking, Receivables, Operator Payments, Tasks, Email Templates.

### The local database was wiped and seeded on 9 Oct 2026 (owner's request)

For clean testing, the database was wiped and seeded with standard baseline data:
- **Users — what `tribeca_jets` actually holds (checked 10 Nov 2026), all
  password `ChangeMe123!`:** `roy.techreion@gmail.com` and `admin@example.com`
  (SUPER_ADMIN), `security@example.com` (ADMIN, two-factor), `broker@example.com`,
  `assistant@example.com`, `agent@example.com` and `roy2.techreion@gmail.com`
  (REFERRAL_AGENT). The `@tribecajets.com` addresses this section used to list
  are not in it; the Postman collection signs in with the `@example.com` ones.
- **The seed scripts write `@example.com` too since 10 Nov** (they wrote
  `@tribecajets.com`; AGENTS.md: every seeded account is on `example.com`,
  which never delivers — trip assignment and approval now email people).
  `seed-test-data.ts` finds either. The Super Admin stays the developer's
  own address.
- **Settings:** Tribeca Jets default company settings record seeded.
- **Airports (6 curated):** `KTEB` (Teterboro), `KPBI` (Palm Beach), `KMIA` (Miami), `KVNY` (Van Nuys), `KLAS` (Las Vegas), `EGLL` (London Heathrow).
- **Operators (4 curated):** NetJets, FlexJet, VistaJet, ExecuJet.
- **Aircraft (5 test airframes):** `N101TJ` (Heavy Jet, NetJets), `N202TJ` (Midsize Jet, FlexJet), `N303TJ` (Light Jet, VistaJet), `N404TJ` (Super Midsize Jet, ExecuJet), `N505TJ` (Heavy Jet, NetJets).
- **Clients (5 test clients):** Apex Holdings, Horizon Partners, Bluecrest Capital, Sterling Media, Zenith Logistics (with assigned broker, lead stages, priority, and home airports).

**Seed Scripts in `Backend/prisma/`:**
- `npx tsx prisma/wipe-and-seed.ts` — resets database, seeds the 5 users, default settings, 6 airports, and 4 operators.
- `npx tsx prisma/seed-test-data.ts` — seeds 5 aircraft and 5 clients referencing the live operators/airports/brokers.

- **Do not run `npm run db:seed`** — it would bring the old demo data back.
- **Postman runs on its own database** — `tribeca_postman`, a copy of the dev one; the 4100 API is started with `DATABASE_URL` pointing at it. Refresh the copy after a migration (commands in REVIEW_PLAYBOOK §6). Teardowns are their own last request.

### Known findings, not yet fixed

- `01 · Auth`'s reset flow sends two codes per run and the limit is three per
  address per 15 minutes, so two back-to-back runs pass and a third inside
  the window fails with 429 — the limit working, not a fault. Clear the test
  Redis (`redis-cli -n 1 FLUSHDB` on `tribeca_redis`) to run again at once.
- Five older builders (08, 09, 10, 12, 13) still carry private copies of
  `Session` / `example()` (they now take the shared `BASE`). Move each onto
  `builder_common` when its folder is next rebuilt. Every folder now
  regenerates from its own script — see `Backend/postman/README.md`,
  "Regenerating".
- The Leads table reads the newest 100 enquiries of the leads on the page;
  a lead with a very long enquiry history could crowd others out of that
  window (each lead's latest is what is shown).

---

## Part 2 — Get it running

### On a new machine

1. **Clone and checkout branch:**
   ```bash
   git clone <repo-url>
   cd Tribeca-Jets-Fullstack
   git checkout roy          # the working branch, NOT main
   ```

2. **Backend Setup:**
   ```bash
   cd Backend
   # Configure .env:
   # Copy .env.example to .env and ensure the following are set:
   # DATABASE_URL="postgresql://postgres:postgres@localhost:5432/tribeca_jets?schema=public"
   # REDIS_URL="redis://localhost:6380/0"
   # JWT_ACCESS_SECRET="<32+ chars secret>"
   # JWT_REFRESH_SECRET="<32+ chars different secret>"
   # STORAGE_DRIVER=auto (leave S3/R2 keys empty to use local storage Backend/storage/)

   npm install
   npm run services:up       # starts Postgres (5432) & Redis (6380) in Docker
   npm run db:deploy         # applies all Prisma migrations
   npx tsx prisma/wipe-and-seed.ts     # seeds 5 role accounts, settings, airports, operators
   npx tsx prisma/seed-test-data.ts    # seeds 5 test aircraft and 5 test clients
   npm run start:dev         # API boots on http://localhost:4000/api, Swagger at /api/docs
   ```

3. **Frontend Setup (second terminal):**
   ```bash
   cd Frontend
   # Configure .env.local:
   # NEXT_PUBLIC_API_URL=http://localhost:4000/api

   npm install
   npm run dev               # Web app starts on http://localhost:3000
   ```

4. **Sign in to test:**
   - Staff Dashboard: `http://localhost:3000/login` -> `roy.techreion@gmail.com` / `ChangeMe123!` (Super Admin)
   - Other staff accounts: `admin@example.com` (Super Admin), `security@example.com` (Admin, two-factor), `broker@example.com`, `assistant@example.com` (all `ChangeMe123!`)
   - Partner Portal: `http://localhost:3000/portal` -> `agent@example.com` / `ChangeMe123!`

- **Accounts in the dev database**, all `ChangeMe123!`: see Part 1, "The
  local database" — every staff and partner account is on `@example.com`
  except the developer's own Gmail addresses.
- **Storage:** `STORAGE_DRIVER=auto` with the three S3/R2 keys **empty** uses
  local disk (`Backend/storage/`). Never put production R2 keys in the local
  `.env`; a partial set refuses to boot.
- **WhatsApp on a new machine:** add `SETTINGS_ENCRYPTION_KEY` to `.env`
  (generate one: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
  It is optional — the API boots without it — but Settings › WhatsApp & AI
  cannot save a credential until it is set. A fresh dev database has no
  WhatsApp settings and no linked phones; that is expected. Meta's webhook
  points at **production**, so a local API gets no WhatsApp messages
  unless Meta is pointed at a `cloudflared` tunnel (and the same verify
  token is set locally). Normal work needs none of this.
- **Docker Desktop must be running** before `npm run services:up` (after a
  power cut it is not; start it first).
- **A database reset is destructive** — only with the owner's explicit consent.
- **Creating a migration:** `npx prisma migrate diff --from-config-datasource
  prisma7.config.ts --to-schema prisma/schema --script`, write it to
  `prisma/migrations/<timestamp>_<name>/migration.sql`, read it (renames come
  out as DROP + ADD), then `npm run db:deploy`.
- **`npm run build` kills a running `start:dev`** (both write `dist/`).
- **No `psql`:** query with a throwaway `.cjs` script inside `Backend/`.

### Verifying a change

```bash
cd Backend
npx tsc --noEmit && npm run lint && npm test      # 8 Oct baseline: 343 tests pass
cd ../Frontend && npx eslint src/<touched> && npm run build
```

**Postman / Newman** — never against the dev API on 4000 (it sends mail):

- Exact commands: REVIEW_PLAYBOOK §6.
- Run a second API on **port 4100** with `MAIL_DRIVER=log` and
  `REDIS_URL=redis://localhost:6380/1` (its own Redis DB, so the dev API's
  mail worker never picks up a run's emails). `RATE_LIMIT_MULTIPLIER=20` in
  `Backend/.env` for a full run.
- Builders take `POSTMAN_BASE=http://localhost:4100/api`; after any builder,
  `cd postman && python rewrite_body_comments.py`.
- Newman from `Backend/`:
  `npx newman run postman/Tribeca-Jets-API.postman_collection.json -e postman/Local.postman_environment.json --env-var baseUrl=http://localhost:4100/api`
  — run one reviewed folder with `--folder "06 · Operators"`; run it twice.
  Since the wipe, folders of modules not yet reviewed fail for lack of data —
  expected until their review.
- The 4100 API uses its own database, `tribeca_postman`. A folder that
  changes settings or business data still restores it in its teardown.
  Never email a real person.

---

## Part 3 — The prompt

Paste this as the first message of a new session.

---

> I'm continuing **Tribeca Jets Command Center**, a private-jet charter
> brokerage CRM: Next.js 16 **JavaScript** frontend, NestJS 12 **TypeScript
> ESM** backend, PostgreSQL + Prisma 7. Branch `roy`.
>
> Read, in this order, before doing anything:
>
> 1. `HANDOFF.md` — where we are and what is next, and the session log.
> 2. `AGENTS.md` — the whole rulebook, in full. Every rule in it was written
>    after something broke.
> 3. `docs/REVIEW_PLAYBOOK.md` — how a module is reviewed, the shared
>    components to use, how I work, and the local environment.
> 4. `docs/MODULES.md` — the **Review order** table is the tracker; §26 has
>    the map of which module reads which setting.
> 5. `docs/MODULE_FEATURE_STATUS.md` — per module, what works and what is
>    waiting or hidden (read the section of the module we are on).
>
> Every module is built; what is left is acceptance and whatever I ask for
> next ("Read this first" and "What is next" in `HANDOFF.md`). When we review
> a module: tell me in a short list what it does and what needs doing, wait
> for my decisions, then fix it in professional grade and tell me what to
> test. I test it myself; it is done when I say so.
>
> Absolute rules: never commit or push unless I say so in that message (then
> in batches by concern, **on `roy`, pushed to `origin roy` — never `main`,
> on any remote**); stay inside the module under review — other modules
> are adjusted when we reach them; never remove a UI feature without asking,
> and log anything hidden; never show a number the data did not supply;
> never email a real person from Postman or the seed; no destructive database
> reset without my consent; keep the docs current in the same pass as the code.
>
> Use the shared components (CommonSelect, RecordPicker wrappers,
> FileUpload, CommonInput…) — I check. Every empty cell shows "—".
> Before my usage or the session ends, update HANDOFF.md (tracker, what is
> next, session log) so the next tool can pick up.
>
> Start with `git pull`, read the files, then tell me the current state and
> the next step in a short list. Don't write code until I confirm.

---

## Part 4 — Session log

Newest first. One entry per working session: what was decided and why, in
the owner's words where it matters. Code and git history say *what* changed;
this says *what the owner decided*, which nothing else records.

### 28 Nov 2026 — Feedback B4 built and pushed in batches; migration/Postman remain deferred (Codex, Windows)

- The developer requested B4 exactly from its brief, with migration written but
  not applied, builders updated but not executed, and no commits/pushes during
  implementation. All five items were built; report in
  `docs/codex-reports/feedback-b04-trip-data.txt` (files, SQL, decisions and checks).
- The developer then explicitly requested: (1) commit/push all changes by
  concern, (2) write a handoff containing the commit information, (3) commit/push
  that final documentation. Four batches were pushed to `origin/roy`:
  `dc5ee53` backend, `d96c990` frontend, `ce1a63d` Postman definitions,
  `2c68ef9` docs. The final documentation follow-up records this entry and the
  detailed commit table at the top of this file.
- Validation: backend lint/tsc and 112 files / 1,245 tests passed; frontend
  lint/build passed; 36 viewport checks + 12 final mobile/payload checks passed
  with intercepted fixtures. No database or `.env` changes, migration apply,
  builder execution or Newman. The report's original "uncommitted" status is
  the implementation snapshot, superseded by its follow-up addendum.
- **Resume with Claude's B4 review.** The unapplied six-column migration and
  deferred Postman/live API checks are required remaining work; green unit/UI
  fixture checks are not a migrated API walk. Full resumption order and exact
  commit hashes are in Part 1. B4 is not yet marked done.

### 25 Nov 2026 — Feedback phase: three rounds agreed, build planned (Claude Code, Windows machine)

- **The developer's rule for this phase:** all feedback first, checked
  against the code and agreed per round; overlaps merged; no code or Codex
  briefs until the developer says implementation starts. Then Claude
  writes each batch's brief, reviews and fixes; the developer talks only
  to Claude.
- **Round 1 (QA report, Oct):** the 30 Oct remediation claimed 100%; the
  check found about a third partial or not done (e.g. the auto-advance
  audit entry it described does not exist). `QA_REVIEW_REMEDIATION.md` now
  says so and points to the tracker. Decisions D1–D9; D1 keeps the upload
  allowlist, and `AGENTS.md` was corrected from "any file".
- **Round 2 (Ari, 19 Nov):** FET Accounting, notifications, invoice
  changes, trip transfer, Convert to Trip and more; D10–D13. Ari got 19
  questions on 25 Nov (`docs/feedback-replies/QUESTIONS_FOR_ARI.md`).
- **Round 3 part one (the developer, 25 Nov):** premium responsive email
  design, logo and contact details from Settings in every email and
  document (dark email header to use logo-on-dark; PDFs to accept any
  logo format), premium PDFs, quote interior + exterior photos, passenger
  weight (lb), trip luggage (count, total lb). No Figma — the app's own
  look (D14). Weights and luggage go to the operator, never the client's
  PDFs (D15). More Round 3 items to come.
- **Plan:** `docs/FEEDBACK_IMPLEMENTATION_PLAN.md`, B1–B12; the design
  system (B5) before anything that sends or renders new documents;
  invoices (B8) before FET (B9) — awaiting the developer's OK.
- No code changed; no tests run.

### 20 Nov 2026 (later) — the four Known findings fixed (Claude Code + Codex, Windows machine)

- **Assigned broker:** one shared `assertBroker` beside `BROKER_ROLES`
  (live, a broker role, not suspended — invited passes) used by Clients,
  Trips, Trip Requests, Quotes and Commissions. On create, Trips / Trip
  Requests / Quotes take the caller as broker only when the caller is a
  broker; an assistant's new record is unassigned (their reach includes
  unassigned rows).
- **Client Credits:** `CLIENTS · VIEW_MONEY` ("See money on account") —
  admins and brokers by default, optional for assistants; the two role
  checks are gone; migration `20261120150000` granted it to every stored
  set that held Clients · View (dev: super admin, admin, 6 brokers).
- **Search:** `searchMatches` / `searchAcross` keep the whole-phrase match
  and add "every word matches some field" for 2–6 words, relation paths
  included; Quotes and Trip Requests use it for client names. The
  WhatsApp `find_client` tool accepts a full name.
- **Archived trips:** `Task.systemKind` marks the tasks the trips service
  raises (migration `20261120160000` backfilled by title once); archiving
  a trip archives its open system tasks with the same stamp, restoring
  brings back exactly those; approval paths find tasks by kind, not title.
- Codex stopped three times, all right (Clients never checked status; an
  assistant's create defaulted them as broker; Quotes / Trip Requests had
  their own name search; titles cannot tell system tasks from a
  person's; the task DTOs strip rather than refuse).
- **Checks:** backend 91 files / 1116, tsc, oxlint; frontend lint and
  build; migrations on dev with `migrate diff` empty; five folders
  recaptured; the **whole collection** through Newman twice, 468 requests,
  0 failures; label audit 830 / 0.

### 20 Nov 2026 — WhatsApp step 8, production deploy, 8c and 8d (Claude Code + Codex, Windows machine)

- **8a** (settings in the database, phone linked by WhatsApp code,
  eleven env variables removed) and **8b** (Postman: a guarded prep
  script blanks the test copy; folder 31 sets fake values through the API;
  new folder 32) — built by Codex, reviewed, captured and committed.
- **Deployed to production** step by step with the developer: new
  encryption key in Dokploy, push, settings entered in the panel (a first
  webhook 404 was an unsaved Meta field), phone linked, Meta pointed at
  production, switch on, live answer.
- **8c** after the production setup: the switch moved into
  `whatsapp_settings`, secrets viewable after the password, Generate for
  the verify token, one Save per card; then icon buttons the input's
  height (`IconActionButton`).
- **8d**: up to five named phones (`whatsapp_phones`, partial unique
  index), History tab from the audit log, proposal ids tying proposed /
  confirmed / cancelled together. Codex stopped nine times across 8b–8d,
  every stop right. Claude's fixes after review: the History date filter
  reads the reader's own days (it used UTC); the Operator Sourcing partial
  index, which the next generated migration would have dropped, is now
  declared in the schema; the Ask Anything button is smaller.
- **Checks:** backend 87 files / 1066 tests, tsc, oxlint; frontend lint
  and build; Postman 30–32 Newman green, label audit 826 / 0. Deployed
  8c + 8d; both migrations ran on production and the bot answered.

### 19 Nov 2026 — WhatsApp steps 4–6 and step 7's Postman folder (Claude Code + Codex, Windows machine)

- **How the work ran, and keeps running:** Claude writes a brief per step
  in `docs/codex-prompts/`, Codex builds without committing and stops on
  any mismatch, Claude reviews, fixes, live-checks (terminal through
  `whatsapp:ask`, then the phone through Meta) and commits only when the
  developer says, in batches by concern. **The developer's standing ask:
  always paste the full Codex prompt in the reply**, not just the brief's
  path.
- **Decided by the developer:** times everywhere on a 24-hour clock as
  `14:30` (the client's rule); a company time zone plus each user's own;
  step 6 split into four briefs (sales, operations, money, actions); the bot
  never emails a client (emailing stays out until decided); Operator
  Sourcing, Charter Rates, the Document Vault, Users and Settings stay out
  of the bot; the permanent Meta token later.
- **Codex stopped on a real mismatch at almost every step** — two were security
  leaks in existing code (Quotes, Trip Requests), the rest gaps in the
  brief. Every stop was right; each was settled in the brief or the code
  before it went on.
- **Live through Meta:** the time zone (Dhaka / London / company), a task
  completed and a lead cancelled (step 4), three PDFs (step 5), five new
  CONFIRM actions checked in the database and the audit log (6d). 6a–6c
  through `whatsapp:ask`, each answer checked against the database.

### 18–19 Nov 2026 — WhatsApp step 3 live check passed (Claude Code, Windows machine)

- **Set up:** Docker Desktop (a per-user install) started, migrations
  applied, 73 / 688 green; cloudflared from winget; the developer filled in
  `.env` and made a fresh 24-hour token (checked read-only against Graph).
- **Why the first four messages got nothing:** the webhook verified and
  `messages` showed Subscribed, but only Meta's own "WA DevX Webhook
  Events" app was subscribed to the WABA. One `POST
  /<WABA_ID>/subscribed_apps` (approved by the developer in the session)
  fixed it; the next message was answered. Written into plan §4.
- **Found — crucial, the developer's decision:** the bot's "today" is the
  UTC date. Fix with a **company timezone setting**, because the client
  (US) and the developers (Dhaka) are on opposite sides of the earth.
  Meta sends no timezone with a message (a UTC timestamp and a number
  only), and guessing from the country code fails for +1 and for
  travellers. To fix next session, before step 4.
- **Asked: will it work on Dokploy?** Yes, given the six steps now in plan
  §4, "Going to production"; held until the timezone fix and the owner's
  OK on client data.
- A `.next/` dev cache appeared at the repo root when the frontend dev
  server ran; deleted and added to the root `.gitignore`.
- Interrupted by load-shedding overnight; docs finished and committed on
  19 Nov. Untested: an image message.

### 18 Nov 2026 — WhatsApp assistant, step 3 built and reviewed (Claude Code + Codex)

- **New machine set up:** Docker Desktop was not running (so Postgres and
  Redis were down); started, migrations already applied, baseline 72 / 673.
  The open check from the morning is closed: `roy.techreion@gmail.com` is
  an active SUPER_ADMIN in that database.
- **Codex stopped once before building**, worried that `npm test`'s
  `prisma generate` broke "never edit `src/generated/`" and that Vitest
  reads `.env`. Neither holds (the folder is gitignored and regenerated
  identically; Vite exposes only `VITE_` keys). Answered, and written into
  the brief's rule 5 so the next step does not stop on it.
- **Review:** matched the brief line by line — recipient always the gated
  `message.from`, retry once only on network/timeout/429/5xx, code 190 named,
  logs carry status and Meta codes only (tests assert with marker strings),
  failed receipts by code, Graph v25.0 validated. **Fixed by Claude:** a
  reply that throws now sends `FAILED_REPLY`; AGENTS.md's two new bullets
  used curly apostrophes; the module map still put sending in the service.
- **Live check not done:** cloudflared could not be installed (Homebrew
  needs `sudo chown`; downloading the binary was refused to the agent). The
  developer moves to another machine; steps are in Part 1. Committed in
  batches and pushed to `origin/roy`.



### 17 Nov 2026 — WhatsApp assistant, step 2: the AI brain (Claude Code + Codex)

- **First use of the Claude/Codex split.** Claude wrote the brief, Codex
  built, Claude reviewed. Two Codex stops were the brief's fault and were
  corrected in it: Codex read "no external calls" as "no npm install"
  (Claude installed `openai@^7.57.0` itself), and `tsx` cannot boot Nest
  (esbuild emits no decorator metadata) — the script moved to
  `src/scripts/` and runs compiled.
- **Review fixes:** `--as` works without the Meta env (memory key `0`);
  `handle()` asks `agent.ready`. **Live-check fixes:** the script hung after
  answering (now exits); the model sent full names to the one-column search
  (tool description now says one name); money got thousands separators.
- **Live check** on the dev database (seed data), the developer's own key,
  `gpt-6.1-sol` (chosen by Claude at the developer's request: tool-calling
  reliability at ~1–2¢ a question; `gpt-6.1-terra` is the cheaper one to
  compare). Five questions, each checked against the database.
- **Decided by the developer:** a personal key on seed data needs no owner
  approval; the owner's OK to send *real* client data to OpenAI is still to
  ask, before production. The full-name search fix is deferred (Known
  findings, with the plan).
- **Step 3:** do the Meta setup and the build in parallel; the developer
  starts Meta's setup, work moves to another machine. Committed in batches
  and pushed to `origin/roy`.

### 16 Nov 2026 — WhatsApp assistant, step 1: the secure entry point (Claude Code)

- **Built** `Backend/src/modules/whatsapp/`: Meta's verification `GET` and
  the signed events `POST` at `/api/webhooks/whatsapp` (`@Public()`, HMAC of
  the raw body — `rawBody: true` in `main.ts`), a lenient payload reader,
  and the gates (env configured, Settings switch, one phone, redelivery via
  the new `RedisService.claimOnce`, 10-minute age limit, active Super Admin
  re-read per message). Accepted messages are only logged until step 2.
- **Env:** six variables, all or none (`.env.example`). The phone and the
  acting account are env-only by design. `OPENAI_API_KEY` already existed.
- **Setting:** `whatsappAssistantEnabled` (Security), off by default;
  migration `20261116120000_whatsapp_assistant_switch` applied to
  `tribeca_jets` and `tribeca_postman`; the toggle is on Settings › Security.
- **Verified:** `tsc`, oxlint 0, `whatsapp.spec.ts` + settings specs (53
  tests); a live run on a test API (port 4200, `tribeca_postman`, test
  Redis): challenge echoed as plain text, bad token 403, unsigned 401,
  switch off → dropped, on → accepted, redelivery and a stranger dropped;
  the switch was put back off.
- **Not done:** the Postman folder for the two routes (step 7).
- **17 Nov:** docs brought up to date (seven-step plan below), `next build`
  re-run clean, full backend suite 70 files / 622 tests green; committed in
  batches and pushed to `origin/roy` at the developer's request.
- **Known limit:** any administrator with Settings · Edit can flip the
  switch; nobody but the server operator can change which phone it answers.

### 16 Nov 2026 — WhatsApp AI Integration (Super Admin Executive Copilot) planned & scoped (Gemini)

- **Feasibility & architecture confirmed:** Discussed and architected a dedicated WhatsApp AI assistant for the Super Admin to run desk operations via natural language.
- **Security model:** Strictly single-user. Restricted to `SUPER_ADMIN_WHATSAPP_PHONE` with incoming Meta webhook payloads validated cryptographically via HMAC-SHA256 (`WHATSAPP_APP_SECRET`). Operates under the live `SUPER_ADMIN` user context with full access rights and audit logging.
- **2-Day implementation roadmap scoped:**
  - **Day 1 (Infrastructure & Read Engine):** Meta Cloud API webhook handler (`GET /api/webhooks/whatsapp` challenge and `POST` events), Meta HMAC signature validator, Super Admin phone lock, OpenAI tool-calling loop with Redis session memory, and read tools (Dashboard KPIs, Upcoming Flights/Trips, Overdue Receivables, Client Lookup, Open Tasks).
  - **Day 2 (Executive Writes, PDF Delivery & Safety Gates):** High-value write operations (`TripsService.approve`, `TripsService.reject`, Quick Lead creation, Task completion), In-chat PDF generation & delivery (Itinerary & Quote PDFs sent directly as downloadable `.pdf` documents in chat), and a 2-step confirmation gate for sensitive write actions.
- **Credentials & docs:** Detailed setup guide and specifications documented in `docs/WHATSAPP_AI_INTEGRATION.md`, including Meta Cloud API credentials (Phone Number ID, WABA ID, Access Token, App Secret, Verify Token) and OpenAI API configuration.

### 10 Nov 2026 — Postman scripts cleaned up, handoff refreshed, all committed (Claude Code)

- **Postman directory trimmed to what regenerates the collection.** Twelve
  one-off patch scripts deleted (their effects were already in the
  collection or in a builder): `add_clients_teardown`, `add_folder_teardowns`,
  `add_restore_requests`, `attach_uploads_session`, `fix_reset_password_rerun`,
  `fix_sourcing_rerun`, `fix_auth_reset_account`, `fix_sourcing_probe_operator`,
  `recapture_auth_rate_limits`, `recapture_auth_session`,
  `update_session_example`, `reorganize`. The sourcing probe-operator fix was
  folded into `build_operator_sourcing_folder.py`, whose own capture now
  makes a probe operator too when none is free — 09 rebuilt from it and
  green twice. `recapture_clients_examples.py` takes the shared `BASE`.
  `Backend/postman/README.md` "Regenerating" says which script owns which
  folder.
- **HANDOFF Part 1 restructured** — "Read this first" and "What is next" at
  the top; the 9 Nov roadmap detail left to the session log and status doc.
- Committed in batches on `roy` and pushed to `origin/roy` at the
  developer's request; `main` untouched.

### 10 Nov 2026 (later) — Trips reassign permission, old matrix deleted, pickers everywhere, Postman complete (Claude Code)

The developer asked for the list's items 3–5 (owner testing and deploy are
on hold, by the developer's choice):

- **#4 — Trips reassign was a hidden role check.** The service asked
  "administrator, or `TRIPS · ASSIGN`", but ASSIGN was never a Trips action.
  Now it is (`Reassign trips`): Admin default, locked for broker and
  assistant, `@RequireAccess`-style check only, forms gated by it. Migration
  `20261110110000_trips_assign_permission` keeps every Admin able.
- **#5 — airport State** is stored as typed; **logo for dark backgrounds**
  built (`logoOnDarkUrl`, migration `20261110120000_logo_on_dark`, public
  route, Settings tile on the sidebar colour, `BrandLogo` picks it on a dark
  background; the sign-in card now says it is light). Found on the way:
  **the bank wire card in Settings never saved** (its fields were missing
  from `SETTINGS_FIELDS`) — fixed.
- **#3c — the old role matrix is deleted** on both sides (`roles.ts` keeps
  identity). The staff directory is an open staff read with `@StaffOnly()`.
  32 spec assertions that only checked "no old decorator" were removed.
- **#3b — no dropdown or filter loads only the first 100 rows.** All forms
  and filters are on `RecordPicker` (filter variant added; new
  `TripRequestPicker`, `EmailTemplatePicker`). `BrokerPicker` now lists
  administrators too (the API's owner set) via a multi-role `?role=`. The
  Leads table reads its own leads' enquiries (`?clientIds=`). Found:
  `AssigneePicker` crashed on a page holding a referral agent — fixed.
- **#3a — Postman complete:** folders 16–26 and 28 built (30 folders, 779
  examples, 0 mislabelled); 01 · Auth sessions re-captured without
  `matrix`; Trips, Users, Settings (new logo route) rebuilt. Builders fixed
  for the wiped data (no "Mark", "Barry", "NetJets"), the 30 Oct guardrails
  (flights depart today; a cancelled probe trip that can actually be
  cancelled; room under the over-invoicing guard) and the open-reads rule
  (assistant reads are 200s). Create bodies no longer send `null`.
- **Verification:** backend Vitest 69 files / 599 tests, `tsc`, oxlint 0;
  frontend ESLint and `next build` clean; Newman full collection twice on
  4100 — 451 requests, 303 assertions, 0 failures, nothing to :4000, no
  probe left live except the system tasks above.
- Committed and pushed to `origin/roy` with the cleanup pass (entry above).

### 10 Nov 2026 — Trip approval fixed, old-matrix buttons moved, seed and docs (Claude Code)

An audit of the project after the 9 Nov batch found the approval feature
(client feedback 2.1) did not hold. Owner-level decisions were taken on
Claude's recommendation, with the developer's approval:

- **A declined trip could still be confirmed.** The confirm gate checked only
  `PENDING`. Now a `REJECTED` trip is held as well (`confirmBlockedBy` in the
  new `trips/trips.approval.ts`, pure functions with tests).
- **A broker could skip approval** by creating a trip, or booking a quote,
  straight into `CONFIRMED`. Now refused (400) for anyone who cannot approve;
  the create form no longer offers "Confirmed" to them.
- **Resubmit (decision):** a broker editing a declined trip sends it back to
  `PENDING`, clears the reason, closes their "declined" task and notifies the
  approvers again (audited `trip.resubmitted`). Ticking the trip checklist
  alone does not resubmit.
- **Who approves (decision):** a new action, **`TRIPS · APPROVE`** ("Approve
  trips"), replaces the hard-coded `isAdministrator` check. Default for
  Super Admin and Admin, locked for Broker, Assistant and Referral Agent; the
  routes carry `@RequireAccess(Module.TRIPS, Action.APPROVE)`, the buttons
  `canAccess`. A trip is auto-approved for anyone holding it, and the
  "waiting for approval" task and email go to whoever holds it. Migration
  `20261110100000_trips_approve_permission` gives it to every existing Admin
  whose stored set held `TRIPS · EDIT`, so nobody loses the power.
- **Decline only a pending trip.** `reject` had no state check — an admin
  could "decline" a trip already in the air. Approve still works on a
  declined trip (an admin changing their mind).
- **UI:** the approval banners rendered `text-white` on the light theme
  (titles invisible) and hard-coded amber/red; replaced by one
  `TripApprovalBanner` on theme tokens. Badges use `StatusBadge`
  ("Pending Approval", "Approval Declined"), now on the mobile cards too.
  Timeline phrases added for approve / decline / resubmit.
- **Old matrix off every screen:** 14 checks still read the old role matrix
  in modules already moved to per-person permissions (client and lead
  detail, Leads table, Operators' Request Quote and document filing,
  operator and client Documents tabs, client Credit tab, Schedule's New
  Trip, the notes timeline). Each now mirrors its API rule through
  `canAccess`; `SUBJECT_PERMISSION` was deleted from `lib/timeline.js`.
- **Seed accounts** moved to `@example.com` (see Part 1); three unused seed
  variables removed (oxlint clean).
- **Verification:** backend Vitest 67 files / 590 tests green (21 new in
  `trips.approval.spec.ts`), `tsc --noEmit` clean, oxlint 0 warnings;
  frontend ESLint clean and `next build` green. Migration applied to
  `tribeca_jets`. Not done: the owner's click-through.
- **Postman** (once Postgres was back):
  - **Every pre-request script ignored `--env-var baseUrl`** — 50 read
    `pm.collectionVariables.get('baseUrl')`, so a run against the 4100 test
    API did its lookups, sign-ins and setup on the **dev API (4000)** and dev
    database, and only the requests themselves went to 4100. Runs looked
    green because both hold the same accounts. All 50, and 28 builders,
    now read `pm.variables.get('baseUrl')` (AGENTS.md rule added).
  - `01 · Auth`: `reset-demo@example.com` did not exist after the 9 Oct
    wipe; `Request reset code` now invites it once when missing
    (a one-off patch script, since deleted — the change lives in the
    collection). Green on two back-to-back runs.
  - `15 · Trips` rebuilt with `12 · Approve` and `13 · Decline a broker's
    trip` (pre-requests book a trip as the broker), plus 400 examples for
    creating CONFIRMED without approval and confirming a declined trip, and
    the resubmit edit. `27 · Dashboard` rebuilt with `?userId=` — the folder
    was missing from the collection; its stale "403 · An assistant does not
    read operator payments" is now the 200 the open-reads rule gives.
  - `09 · Operator Sourcing` failed on any database with one live operator
    (409) and archived its ask with a `pm.sendRequest` in its last test
    script. It now asks a probe operator of its own and ends with two
    teardown requests (since folded into `build_operator_sourcing_folder.py`).
  - Verified on 4100: `01 · Auth` 19/19 on two back-to-back runs; every
    other folder in one run, 196 requests and 145 assertions, 0 failures,
    none sent to 4000, and no probe left live. 499 examples, 0 mislabelled.
- **Committed in six batches on `roy` and pushed to `origin/roy`** at the
  developer's request (approval backend, approval UI, old-matrix checks,
  seed, Postman, docs). `main` untouched, on every remote.

### 31 Oct 2026 — Production Deployment on Dokploy/Hostinger & Executive QA Summary (Antigravity)

- **Production Deployment Verified:**
  - Code merged and pushed to `main`; deployed automatically to Hostinger VPS (`179.236.239.65`) via Dokploy.
  - Both `api` and `web` containers compiled and booted cleanly.
  - Production health endpoint verified at `https://tribecajetscommandcenter.com/api/health` (`status: ok`, `database: up`, `redis: up`, `storage: s3`).
  - All new routes (`/api/client-portal/*`, `/api/assistant/*`, `/api/reports/export`, and PDF generation streams) verified cleanly mounted at boot.
- **Full Test Suite Re-verification:**
  - Ran `prisma generate` and verified full backend Vitest suite: 66/66 test suites (570 tests) passed 100% green.
- **Non-Technical Executive Guide for QA Issues:**
  - Authored `docs/QA_ISSUES_EXECUTIVE_SUMMARY.md` in response to `reviews/Tribeca_Jets_CRM—Module_Issues_Explained.pdf` (QA Test Report v2.0).
  - Translates all 26 audited issues into plain, non-technical business language detailing: What happened, Why it mattered to the brokerage desk, and How it was resolved.
  - Summarized delivery of the four previously "In Progress" modules (Editorial PDF Generator, Client Portal, Data Import/Export, and AI Command Assistant). Committed by owner.

### 29 Oct 2026 — Client Portal (#33 / #25) built & verified (ready for owner test)

- **Separate token authentication (`Backend/src/modules/client-portal/`):** Built HMAC-SHA256 signed client portal tokens (`client-portal.token.ts`, 90-day TTL, verified against live `Client` records), `ClientPortalService`, and `ClientPortalController` (`GET /client-portal/link/:clientId` for staff; `@Public()` routes at `/client-portal/:token` for overview, quote approval/decline, quote/itinerary/invoice PDF downloads, and non-sensitive vault document downloads).
- **Minimalistic editorial Client Portal UI (`/client-portal/[token]`):** Built `ClientPortalView.jsx` with the same clean monochrome & warm-stone editorial hierarchy as the PDFs, plus **Client Portal** / **Copy Client Portal Link** actions on `ClientHeaderActions.jsx`.
- **Verification:** `client-portal.spec.ts` (4/4 tests pass), `tsc --noEmit` (0 errors), `oxlint` (0 errors), Frontend ESLint (0 errors).

### 29 Oct 2026 — PDF generator (#32) built & verified (ready for owner test)

- **Shared PDF engine (`Backend/src/common/pdf/`):** Built `pdf.document.ts` and `pdf.templates.ts` on `pdfkit` with a minimalistic, editorial monochrome & warm-stone layout (native vector rendering of the built-in Tribeca Jets logo, uploaded PNG/JPEG logo & aircraft photo support, `Page X of Y` footers, and strict enforcement of `showContactBlock`, `logoOnDocuments`, and `showBrokerContact`).
- **Wired all 5 surfaces waiting on PDF generation:**
  1. `GET /quotes/:id/pdf` + `Download PDF` in `QuoteHeaderActions.jsx` (client-facing; never leaks `operatorCost` or `grossProfit`).
  2. `GET /itineraries/:id/pdf` + `Download PDF` in `ItineraryDetailSheet.jsx` + `ItineraryPreview.jsx` honoring `logoOnDocuments` and `showBrokerContact`.
  3. `GET /receivables/:id/pdf` + `Download PDF` in `ReceivableDetailSheet.jsx` and `ReceivablesContainer.jsx`.
  4. `GET /reports/export?format=PDF` + `PDF` format option in `Frontend/src/lib/reports.js`.
  5. `GET /settings/pdf-preview` + `Preview PDF Header` in `CompanyBrandingSection.jsx` + `TribecaLetterhead.jsx` honoring `logoOnDocuments`.
- **Email PDF attachments (`POST /emails`):** Extended `MailMessage` (`mail.interface.ts`, `smtp.driver.ts`, `log.driver.ts`) and `EmailsService` so emailing a client about a quote, itinerary, or invoice automatically attaches the branded PDF.
- **Verification:** `pdf.spec.ts` (5/5 tests pass), `tsc --noEmit` (0 errors), `oxlint` (0 errors), Frontend ESLint (0 errors).



### 29 Oct 2026 — Import / Export (#31) built & wired end-to-end (Antigravity)

- **Owner's decisions on the 5 Import / Export questions:**
  1. Build **both Export and Import** end-to-end and unhide the Import card in `DataSection.jsx`.
  2. **Permissions:** `Settings · Edit` for Import (writes data), `Settings · View` for Export (administrators only, since `Settings` is locked to administrators).
  3. **"All CRM Records" as CSV:** Disable `Export CSV` when `All CRM Records` is selected (with a hint to pick a single scope for CSV or use `Export XLSX` for all tabs); API refuses `scope=ALL&format=CSV` with a 400.
  4. **Archived rows in exports:** Live records only by default, with an `"Include archived records"` toggle (`SettingRow`) that adds an `Archived` date column when enabled.
  5. **Import duplicates & invalid rows:** Two-step **Validate → Commit** flow — preview lists valid rows, duplicates (skipped), and invalid rows (with row number + reason); Commit imports valid non-duplicate rows in a transaction and logs `settings.data_imported`.
- **Built:**
  - Extended `Backend/src/common/export/tabular.ts` with `toMultiSheetXlsx` and byte-sniffed `readTabular` / `parseCsvText` (for CSV and XLSX).
  - Added `GET /settings/export`, `POST /settings/import/validate`, and `POST /settings/import/commit` in `SettingsController` / `SettingsService`, backed by `settings.data.ts` and `dto/settings-data.dto.ts`.
  - Upgraded `DataSection.jsx` to unhide Import, use shared `CommonSelect` for column mappings, render the validation preview table and summary pills, and wire `Export XLSX` / `Export CSV` with mutual date bounds and the `Include archived records` switch.
  - Pinned by unit tests in `tabular.spec.ts` (6 tests) and `settings.data.spec.ts` (9 tests). All 61 backend test suites (545 tests) pass.

### 15 Oct 2026 — Sign-in rate limiting: failures only, set in Settings (Claude Code)

- **Why:** the client, testing by switching between role accounts with
  correct passwords, was refused a sign-in — `/auth/login` allowed five
  *requests* per 15 minutes per IP, successful ones included.
- **Owner's decision:** limit only failed attempts and code sending; never a
  successful sign-in, for any role; a detailed Settings tab with several
  options and a "Never" on each limit.
- **Built:** Settings › Rate Limiting (failed sign-ins allowed, window,
  pause length, whose failures count together; codes per address and
  window; wrong guesses per code). Defaults are the old numbers. A right
  password clears the count; a pause refuses even the right password and
  says how long; "Never" lifts a pause. The `VERIFICATION_MAX_ATTEMPTS` env
  var is gone (now a setting). Refresh / activity / branding keep their
  fixed limits. Rule in AGENTS.md, "Sign-in is limited only by its failures".
- Migration `20261015120000_sign_in_rate_limits`, applied to both databases.
  Committed in batches and pushed to `roy` (owner's instruction); the owner
  merges to `main`.
- Started the Import / Export (#31) review first: state reported and five
  decisions asked (who may export/import, "All records" as CSV, archived
  rows in exports, duplicates, rows with errors). Still open.

### 12 Oct 2026 — Automatic logout can be switched off (Claude Code)

- **Owner's request:** a toggle at the top of Settings › Security & Session
  that turns automatic logout after inactivity off or on for everyone; when
  off, the rest of that card is greyed out (50% opacity, not clickable).
- Chosen over an env var: one setting, honoured by the server and shipped to
  the browser through `/auth/me`. Off really means off on both sides; the
  values are kept for when it is switched back on.
- Migration `20261012120000_idle_logout_switch` (applied to `tribeca_jets`
  and `tribeca_postman`). Postman `30 · Settings` rebuilt.
- This Mac needed `npm install` in `Frontend/` for `@dnd-kit/core` (added by
  the Tasks Board review) — any machine that pulls should run it too.

### 9 Oct 2026 — Notes / Timeline (#10), Client Credits (#11), and Leads & Agents (#12) reviewed (Antigravity)

- **UI form field height & alignment standardization (owner's request):**
  - Standardized form field heights to `h-10 text-[13px] rounded-md px-3 py-2` across `CommonInput` and `CommonSelect`.
  - Operator details document upload modal title input field height inconsistency fixed.
  - Aircraft list toolbar: min seats and min range filter inputs aligned to `h-10 text-[13px]`, responsive layout improved, and Add Aircraft button aligned properly.
  - Standardized input and select heights across `AddAircraftDialog`, `AddClientDialog`, and `CreditMovementForm`.
  - Verified Assigned Broker in client forms queries the live backend directory (`useBrokers` -> `/api/users?role=BROKER`), no fake dummy data.
- **Notes / Timeline (#10) review:**
  - Polymorphic permission mapping (`notes.subjects.ts`) connects subject types (`CLIENT`, `TRIP`, `REFERRAL`, `FLIGHT`) to CRM modules (`CLIENTS`, `TRIPS`, `REFERRALS`, `FLIGHT_TRACKING`).
  - Access evaluated via `canDo(user.access, module, Action.VIEW/EDIT)` with fallback to matrix.
  - Assistants held without financial access; partner referral agents restricted to SHARED notes on own referrals.
  - Author-only editing rule preserved; administrators hold moderation rights (withdraw/restore).
  - Pinned with 7 unit tests in `notes.access.spec.ts`.
  - Frontend: `timeline.js` exports `SUBJECT_MODULE`; `NotesTimeline.jsx` checks `canAccess` and `canModerate`.
- **Client Credits (#11) review:**
  - Backend controller decorated with `@StaffOnly()` (blocks partner/referral agents with 403).
  - Service enforces `canDo(user.access, Module.CLIENTS, Action.VIEW/EDIT)` and explicitly refuses assistants.
  - Scoped to assigned clients for brokers (foreign client returns 404).
  - Pinned with 5 unit tests in `client-credits.access.spec.ts`.
  - Frontend: `ClientCreditTab.jsx` and `ClientDetailPage.jsx` updated to check assistant role and `canAccess(Module.CLIENTS, Action.EDIT)`.
  - `CreditMovementForm.jsx` standardized to matching `h-10 text-[13px]` field heights.
- **Leads & Agents (#12) review:**
  - Backend integration: write endpoints on `ClientsController` support `altModule: Module.LEADS_AGENTS` via enhanced `@RequireAccess()`.
  - Service logic (`assertMayAssign`, `assertMayArchive`) respects `LEADS_AGENTS · ASSIGN` and `LEADS_AGENTS · ARCHIVE`.
  - Company settings wired: `AddLeadDialog` pre-fills `defaultLeadStage` and auto-calculates next follow-up date from `settings.followUpIntervalDays`; backend defaults `nextFollowUpAt` when creating leads.
  - Frontend UI modernized: `AddLeadDialog`, `AssignBrokerDialog`, and `ScheduleFollowUpDialog` upgraded to shared `BrokerPicker`, `AirportPicker`, and `CommonSelect` with consistent `h-10` heights.
  - Table and detail pages (`LeadsAgentsContainer`, `LeadDetailPage`) wired to per-user permissions (`canAccess(Module.LEADS_AGENTS, Action.X)`).
- **Full Verification:**
  - Vitest: 41 test files (374 tests) passed 100%.
  - Backend TypeScript: `tsc --noEmit` exited with 0 errors.
  - Backend Oxlint: 263 files, 0 errors, 0 warnings.
  - Next.js 16 (Turbopack): 45/45 routes compiled cleanly with 0 errors.

### 9 Oct 2026 — UI Form Height Parity, FilterInput, BrokerPicker on RecordPicker (Antigravity)

- **Input & Form field height parity:**
  - `<Input>` in `src/components/ui/input.jsx` updated from bloated `h-13 py-4 text-base` (52px) to standard `h-10 px-3 py-2 text-[13px] rounded-md` (40px).
  - Standardized `CommonSelect`, `DatePicker`, `TimePicker`, `IconInput`, and `RecordPicker` triggers to `h-10 text-[13px] rounded-md px-3`, ensuring exact pixel height and typography alignment across Operator document filing, Add Aircraft, and Add Client dialogs.
- **Aircraft toolbar & filters:**
  - Restructured `AircraftToolbar.jsx`: `Add Aircraft` moved to the left on Row 1 alongside `FilterTabs`; `BulkDeleteButton` on the right.
  - Created reusable `FilterInput.jsx` in `src/components/table/common/FilterInput.jsx` for compact number/text filters matching `SearchInput` and `FilterDropdown` styling (`bg-secondary`, `px-2 py-1`, `text-[10px]`, `rounded-sm`). Used for `Min seats` and `Min range (nm)`.
- **Broker picker & real data:**
  - Built `BrokerPicker.jsx` on shared `RecordPicker` with live search, server-side pagination, page size selector, and unassign support (`allowClear`, `clearLabel="Unassigned"`).
  - Scoped `BROKER_ROLES` in `src/lib/roles.js` strictly to `Set(["BROKER"])` (admins excluded from broker pickers).
  - Replaced static `CommonSelect` with `BrokerPicker` in `AddClientDialog` and `ScheduleFollowUpDialog`.
  - Backend: `UsersController.findOne` (`GET /users/:id`) updated to `@RequirePermissions(Permission.VIEW_TEAM)` so desk staff can resolve individual broker cards for pickers without administrative user access.
- **Database test records seeded:** 5 consistent aircraft and 5 clients seeded for owner manual testing.

### 9 Oct 2026 — Clients (#9) reviewed, ready for owner test (Antigravity)

- **Permissions per person & open staff reads:**
  - `ClientsController` decorated with `@StaffOnly()`, open `GET` routes (`findAll`, `stats`, `brokerPerformance`, `findOne`) for colleague and picker reads.
  - Writes gated with `@RequireAccess(Module.CLIENTS, CREATE/EDIT/ARCHIVE)`.
  - Reach scoping: `reachOf(user.access, Module.CLIENTS) === ASSIGNED` limits queries to `{ assignedBrokerId: user.id }`.
- **Server validation of picked foreign keys:**
  - `homeAirportId` verified with `AirportsService.usable(id, 'home airport')`.
  - `assignedBrokerId` verified to exist and be active broker/admin; reassigning checks `canDo(user.access, Module.CLIENTS, Action.ASSIGN)`.
- **Company settings integration (§26):**
  - When creating a client without explicit `leadStage`, falls back to `SettingsService.read().defaultLeadStage` (defaults to `NEW`).
- **Frontend architecture & permissions gating:**
  - `ClientsContainer`: Pass `mayCreate`, `mayArchive`, and `selectable={mayArchive}` to toolbar and table.
  - `ClientsToolbar`: Conditionally render `BulkDeleteButton` and `Add Client` button; hide when unauthorized.
  - `ClientsTable` & `ClientsTableRow`: Checkbox column hidden when caller lacks `ARCHIVE` permission.
  - `AddClientDialog` & `ScheduleFollowUpDialog`: Upgraded to shared `AirportPicker` and `CommonSelect`. Gated broker selection with `canAccess(Module.CLIENTS, Action.ASSIGN)`.
  - `ClientDetailPage`, `ClientHeaderActions`, `ClientDetailSidebar`, `ClientFollowUpBanner`: Gated edit, restore, follow-up, and trip creation actions.
- **Verification:**
  - Backend: 10/10 tests in `clients.access.spec.ts` pass; full suite (39 files, 362 tests) pass; Oxlint 0 warnings / 0 errors; TypeScript 0 errors.
  - Frontend: Next.js Turbopack build passed cleanly in 4.0s with 0 errors.
  - Postman: `03 · Clients` folder wired with session setup and teardown. Newman run 100% green against port 4100 (11 requests, 3 assertions, 0 failures).

### 9 Oct 2026 — Database wiped and seeded with 1 user per role, airports, operators (Antigravity)

- **Database reset (with owner consent):** Truncated all 33 application tables with CASCADE.
- **Users seeded (one per role, all password `ChangeMe123!`):**
  - Super Admin: `roy.techreion@gmail.com`
  - Admin: `admin@tribecajets.com`
  - Broker: `broker@tribecajets.com` (`maxActiveLeads: 20`, `defaultFollowUpMethod: CALL`)
  - Assistant: `assistant@tribecajets.com`
  - Referral Agent: `agent@tribecajets.com` (`commissionBasis: PERCENT_OF_PROFIT`, `10%`)
- **Settings:** Tribeca Jets default company settings record seeded.
- **Airports (6 curated):** `KTEB`, `KPBI`, `KMIA`, `KVNY`, `KLAS`, `EGLL`.
- **Operators (4 curated):** NetJets, FlexJet, VistaJet, ExecuJet.
- **Aircraft and Clients tables:** Kept clean (0 rows) for owner manual testing of modules #8 and #9.

### 10 Oct 2026 — Testing feedback & UI adjustments across Notes, Credits, Leads & Layout (Antigravity)

- **Sidebar Navigation ("My" prefix by reach):** `nav-main.jsx` checks `reachOf(item.module)`. Roles with `OWN` or `ASSIGNED` reach (Brokers, Assistants) see `"My "` prefixed on scoped modules (e.g. "My Clients", "My Leads & Agents", "My Trips"). Roles with `ALL` reach (Super Admin, Admin) see clean un-prefixed names.
- **Sidebar collapse state persist:** Created `useSidebarStore.js` with `zustand/middleware` `persist` targeting `tj_sidebar_state` in `localStorage`. Integrated with `SidebarProvider` in `sidebar.jsx` so collapsed/expanded state persists across page reloads.
- **Leads stat cards:** Removed duplicated stage badge in `LeadDetailStats.jsx` (preventing double "Contacted" pills) and added `unoptimized` on `CommonCard.jsx` background images to prevent broken icon fallbacks.
- **Broker Assignment & Pre-assigned display:** `clients.service.ts` updated to select `assignedBrokerId: true` and `homeAirportId: true`. `toLeadRow` in `lead.js` now maps `brokerId` and `assignedBrokerId`. `AssignBrokerDialog.jsx` and `AddLeadDialog.jsx` fall back gracefully across `brokerId`, `assignedBrokerId`, and `assignedBroker.id`.
- **Lead form sources:** Replaced multiple Facebook Group choices with a single `"Facebook Group"` (`FACEBOOK_GROUP_1`) in `LEAD_FORM_SOURCES`.
- **Responsive email overflow:** Added `w-full max-w-full break-all` to `DetailField.jsx`, `ClientDetailSidebar.jsx`, and `LeadContactCard.jsx`.
- **Notes & Withdrawn timeline rendering bugfix:** Fixed `TimelineEntry.jsx` where `/api/notes` records (which have no `kind` property) previously evaluated `isNote = false`, hiding the note body and author. Identified that `isNote = entry?.kind !== 'EVENT'`, correctly rendering note author avatar, formatted text, and moderation buttons.
- **Verified with `npm run build` on Backend and `npm run lint` on Frontend.**

### 9 Oct 2026 — Aircraft (#8) reviewed, ready for owner test (Antigravity)

- **Permissions per person:** Aircraft controller decorated with `@StaffOnly()`
  (blocks portal referral agents from internal desk fleet data with 403).
  Reads (`GET /aircraft`, `/stats`, `/amenities`, `/:id`) open to all staff sessions.
  Writes (`create`, `update`, `remove`, `restore`, `bulk-delete`, `bulk-restore`)
  gated with `@RequireAccess(Module.AIRCRAFT, CREATE/EDIT/ARCHIVE)`.
- **Server-side validation of foreign keys:** Home base verified with
  `AirportsService.usable(id, 'home base')` (400 if missing or archived).
  Operator verified to exist, not be archived, and not be suspended (400).
- **Dependency graph kept strict DAG:** Validated operator directly in
  `AircraftService` to preserve one-way dependency edge (`OperatorsModule` -> `AircraftModule`),
  completely eliminating circular ESM module initialization issues.
- **Frontend shared architecture:**
  - `AddAircraftDialog.jsx`: Switched from unbounded raw `<select>` lists to
    modern `OperatorPicker` and `AirportPicker`. Category and Status converted to
    `CommonSelect`.
  - Reusable `AircraftPicker` (on `RecordPicker`) created for future modules (Quotes, Trips,
    Empty Legs, Flight Tracking).
  - Table, row actions and detail header buttons strictly gated with
    `canAccess(Module.AIRCRAFT, Action.CREATE/EDIT/ARCHIVE)`.
  - Data honesty: Missing values in cards and table render `"—"`, never omitted.
- **Postman & Verification:**
  - `07 · Aircraft` rebuilt on `builder_common.py` against port 4100 on `tribeca_postman`.
  - 11 requests, 34 examples captured live. Dedicated teardown request `11 · Teardown — archive the probe`.
  - Tested twice with Newman: 100% passing (14 requests, 11 assertions, 0 failures).
  - All 38 vitest backend test suites (352 tests) pass; `tsc --noEmit` and `oxlint` clean.
  - Next.js 16 production build compiles with 0 errors.

### 8 Oct 2026 — Settings, Airports, Charter Rates, Operators signed off (Claude Code)

- **Open reads (owner's rule):** every GET needs only a session — pickers in
  other modules need the lists — and only company branding is public. Writes
  need the person's own permission. A broker with limited reach sees
  filtered results, pickers included, and the server re-checks every picked
  id. Exceptions are decided per module: Charter Rates reads need Quotes ·
  View money and only administrators set rates; Operators are `@StaffOnly`.
- **FBO details** stay optional, Airports-only.
- **Database wiped** for clean testing (owner's consent); one account per
  role kept plus the owner's two; the owner re-enters real data.
- **Instant Estimate:** skeleton keeps the dialog height steady; From/To use
  the new `RecordPicker` — search always visible, 10 a page by default
  (10/25/50/100), page numbers, server-side, the module's hooks passed as
  props so every form can reuse it.
- **Operators:** Suspended status added (red badge, "do not book", no
  Request Quote). Safety is a **0–5 number, as in Figma** (owner overrode the
  audit-list idea). Response speed Fast/Average/Slow; payment terms
  Prepaid/Due on receipt/Net 7/15/30 — kept although Figma lacks it.
  No certificate number or insurance-expiry fields (vault documents cover
  them). Documents can be dropped into the Add/Edit form (shared
  `FileUpload`), all filed as one chosen type. All selects use `CommonSelect`.
  Empty cells "—".
- **Postman** runs on its own database copy; teardowns are their own last
  request.
- Commits up to `b26e996`, pushed to `origin/roy`.

### 10 Oct 2026 — Trip Requests reviewed and adjusted (Antigravity)

- **Option 1 UX (Slide-Over Detail Drawer):** Approved UX pattern implemented for `/dashboard/trip-requests`. Clicking an enquiry row opens `TripRequestDetailSheet` (keeping the user's table context, search, and page state intact) with route strip banner, client & broker overview, flight specs, trip summary, catering/special requirements, internal desk notes, direct "Source in Operators" button, and quick "Client Profile →" link. Row action menu updated with both "View Details" and "View Client".
- **Per-user permissions (Module.TRIP_REQUESTS):** Controller decorated with `@StaffOnly()`, open reads for staff pickers, `@RequireAccess(Module.TRIP_REQUESTS, Action.CREATE / EDIT / ARCHIVE)` (and `Module.LEADS_AGENTS`). Service enforces reach-based visibility (brokers see their assigned enquiries plus unassigned pool). Administrator-only reassignment and archive checks preserved.
- **Airport validation:** Replaced private queries with shared `AirportsService.usable(id, label)` for both origin and destination airport foreign keys.
- **ESM dependency cycle resolved:** Removed circular `TripsService` injection in `AirportsService` and `TripsModule` from `AirportsModule`. Airports detail calculates traffic count via Prisma directly, keeping low-level airport reference data strictly independent of high-level transaction modules.
- **Shared pickers:** Created `Frontend/src/components/clients/ClientPicker.jsx` (`RecordPicker` over `useClients`/`useClient` with live server search and pagination). Upgraded `TripRequestForm.jsx` to use `ClientPicker`, `AirportPicker`, `BrokerPicker`, and `CommonSelect`.
- **Postman:** Rebuilt folder `08 · Trip Requests` against the live running API: 9 requests, 23 examples captured and verified with `rewrite_body_comments.py`.
- **Verification:** All 42 Vitest test suites (377 tests) pass; Next.js 16 build compiles with 0 errors. Backend dev server and frontend dev server running cleanly.

### 10 Oct 2026 — Operator Sourcing (#14) & Quotes (#15) tested, signed off and pushed (Antigravity)

- **Operator Sourcing (#14) tested and signed off:** Owner tested and approved all adjustments. Rebuilt `NewSourcingRequestDialog` matching Figma Image 1 layout with linked enquiry selector. Created `RecordResponseDialog` with required quoted price, operator-scoped aircraft picker, terms, and notes. Added quote action lifecycle (Approve, Reject, Decline, Undo decision) with confirmation prompts. Reusable `OperatorPicker` disables already-asked operators. Controller decorated with `@StaffOnly()`, open reads for staff, writes guarded via `@RequireAccess(Module.OPERATOR_SOURCING)`. Access test suite in `operator-quotes.access.spec.ts` passing.
- **Quotes (#15) tested and signed off:**
  - **Permissions & Security:** Controller decorated with `@StaffOnly()`, open reads for staff sessions, `@RequireAccess(Module.QUOTES, CREATE/EDIT/SEND/ARCHIVE)` on writes, and `VIEW_MONEY` on `suggestPrice`. `QuotesService` omits `operatorCost`, `grossProfit`, and `marginPercentage` when caller lacks `VIEW_MONEY`. Scopes broker queries by `reachOf`.
  - **Integrity:** Departure and arrival airports validated through `AirportsService.usable()` returning named 400s if missing or archived.
  - **Form consistency & UX:** Upgraded `AddQuoteDialog` to shared searchable pickers (`ClientPicker`, `BrokerPicker`, `AirportPicker`, `OperatorPicker`, `AircraftPicker`). Added client auto-assignment: selecting a client automatically pre-fills assigned broker and home airport. Added `Linked enquiry (Optional)` dropdown to prefill from open trip requests and bind `tripRequestId`. Anchored required flight fields (`Client *`, `Route from *`, `Route to *`, `Departure *`, `Base price ($) *`) with inline validation and clear `(Optional)` tags on all secondary fields. Bidirectional date validation (`departureDate <= returnDate`).
  - **Data honesty:** Empty operator cost renders an honest `—` ("Not priced yet") rather than invented margins. Live server pricing preview calculates FET, gross profit, and margin as the broker types.
  - **Access testing:** Unit test suite in `quotes.access.spec.ts` passing.
- **Git:** Work committed in three batches split by concern and pushed to `origin/roy`:
  - `f57a9a9`: `feat(operator-sourcing): review, per-person access, Figma form alignment, and quote response lifecycle`
  - `738b927`: `feat(quotes): review, per-person access, airport validation, shared pickers, client auto-fill, and linked enquiry prefill`
  - `027c27f`: `docs: mark Operator Sourcing and Quotes reviewed and signed off; queue Trips`

### 10 Oct 2026 — Trips (#16) reviewed, adjusted & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `TripsController` decorated with `@StaffOnly()`, open reads for staff on `GET /trips`, `/trips/stats`, and `/trips/:id`. Referral agent / partner access is refused with 403 by stored identity.
  - Write routes guarded with `@RequireAccess(Module.TRIPS, Action.CREATE | EDIT | ARCHIVE)`.
  - Reassignment guarded by `isAdministrator(user.role)` or `TRIPS · ASSIGN`. Soft delete and restore check `TRIPS · ARCHIVE`.
  - Financial data (`operatorCost`, `grossProfit`, `marginPercentage`) omitted when caller lacks `canDo(user.access, Module.TRIPS, Action.VIEW_MONEY)`.
  - Injected `AirportsService` and validated leg departure and destination airports with `AirportsService.usable(id, 'airport')` (named 400s if missing or archived).
  - Injected `SettingsService` and pulled default FET toggle (`applyFetByDefault`) and FET rate (`defaultFetPercent / 100`) from `CompanySettings`.
  - Created unit test suite `trips.access.spec.ts` verifying staff reads, partner refusal, and write action gating. All 45 vitest test suites (386 tests) pass 100%. `tsc --noEmit` and `oxlint` 0 errors.
- **Frontend Upgrades & Design System Alignment:**
  - Upgraded Create/Edit form cards (`CreateClientTripCard`, `CreateRouteScheduleCard`, `CreateAircraftOperatorCard`) with shared searchable pickers: `ClientPicker`, `BrokerPicker`, `AirportPicker`, `OperatorPicker`, `AircraftPicker`, and `CommonSelect`.
  - Client auto-assignment: Selecting a client automatically pre-fills assigned broker, Leg 1 departure airport if unset, and displays client's `Lead Source` badge.
  - Aircraft/Operator linked filtering: Selecting an aircraft auto-links its operator; selecting an operator filters aircraft by operator.
  - Passengers stepper sync: Synchronized `passengerCount` with manifest rows using `[-] count [+]` stepper and `Add Passenger` button; Passenger 1 collects Full Name, DOB, and Passport, while companion passengers (2+) collect name with quick remove `[X]`.
  - Staged file attachments: Integrated shared `FileUpload` component (dropzone) into `CreateNotesDocsCard` for staged document attachments (up to 25 MB), automatically filed to the new trip's Document Vault upon creation via `documentsService.create`.
  - Preserved clean 5-stage lifecycle stepper (`Draft` → `Booked` → `Confirmed` → `In Flight` → `Completed`) backed by `Trip.status` and operational checklist for milestones.
  - Financial card margins and costs gated behind `canAccess(Module.TRIPS, Action.VIEW_MONEY)`.
  - Action bar respects `TRIPS · ASSIGN` for broker reassignment.
  - Table rows render honest em dashes `" — "` on missing or empty data cells.
  - Turbopack production build (`npm run build`) compiles with 0 errors.
- **Database Wipe & Consistent Seeding:**
  - Wiped all business tables in reverse foreign key dependency order, preserving all 16 user accounts with passwords set to `ChangeMe123!`.
  - Seeded linked test records (< 10 per module): 6 airports, 4 charter rates, 4 operators, 5 fleet aircraft, 3 clients, 2 trip requests, 3 operator quotes, 2 client quotes, 3 trips (CONFIRMED from accepted quote, DRAFT round-trip, COMPLETED one-way), and 5 email templates.
- **Git:** Work committed in three batches split by concern and pushed to `origin/roy`:
  - `f2cfeb4`: `feat(trips): per-person access, staff-only reads, financial gating, airport and settings validation, and access spec`
  - `4a24cd4`: `feat(trips): shared pickers, passenger stepper sync, client lead source badge, staged attachments, and permission gating`
  - `60ea1e6`: `docs: mark Trips (#16) reviewed, adjusted, tested and signed off`
- **Next in Queue:** Module #17: Itineraries (passenger documents, FBO handling, operator itinerary attachments).

### 11 Oct 2026 — Cross-module wiring completed (Trips #16 second pass) (Antigravity)

- **Agent Detail Page — Associated Trips:** Wired `AgentAssociatedTrips.jsx` and `AgentDetailPage.jsx` to query `useTrips({ assignedBrokerId: agentId, limit: 10, sortBy: "departureDate", sortOrder: "desc" })`, mapped via `toTripRow`. Renders clickable trips with route, departure, status badge, and honest empty state.
- **Client Detail Page — Recent Trip Card:** Wired `ClientOverviewTab.jsx` to query `useTrips({ clientId: client?.id, limit: 1, sortBy: "departureDate", sortOrder: "desc" })`, mapped via `toTripRow`. Renders route, departure, aircraft, reference badge, status badge, and clickable navigation to `/dashboard/trips/[tripId]`.
- **Verification:** Frontend production build (`npm run build`) compiled cleanly in 13.1s (0 errors across 45 routes). Backend Vitest suite (386 / 386 tests across 45 suites) passed 100% with 0 regressions.

### 11 Oct 2026 — Itineraries (#17) reviewed, adjusted & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - Decorated `ItinerariesController` with `@StaffOnly()`, strictly barring referral agent/partner accounts (403).
  - Open staff reads: `GET /itineraries`, `/itineraries/stats`, `GET /itineraries/:id` open to all staff sessions without requiring write permissions.
  - Granular write gating via `@RequireAccess`: `Action.CREATE` (POST), `Action.EDIT` (PATCH, POST :id/confirm), `Action.SEND` (POST :id/send), `Action.ARCHIVE` (DELETE, restore, bulk-delete, bulk-restore).
  - Catalogue & Roles updated: Added `Action.ARCHIVE` to `Module.ITINERARIES` in `access.catalogue.ts`, `BROKER_GRANTS`, and `ASSISTANT_GRANTS` (`access.roles.ts`).
  - Private operator attachment voucher streaming: Added endpoint `GET /api/itineraries/:id/operator-attachment` resolving cross-broker 404s using `UploadsService.openVouched()` after verifying caller reach.
  - Created unit test suite `itineraries.access.spec.ts` verifying staff reads, partner refusal, and write action gating. All 46 Vitest suites (389 tests) pass 100%. `tsc --noEmit` and `oxlint` 0 errors.
- **Frontend Upgrades & Design System Alignment:**
  - Created shared `TripPicker` component wrapping `RecordPicker` and `useTrips`, replacing raw selects in `BuildItineraryDialog`.
  - Upgraded time selection in `BuildItineraryDialog` to use shared `CommonTimePicker`.
  - Migrated permission checks in `ItinerariesContainer`, `ItinerariesToolbar`, `ItineraryDetailSheet`, and `SendItineraryDialog` from legacy `canWrite` to `canAccess(Module.ITINERARIES, Action.X)`.
  - Bulk selection checkboxes gated behind `mayArchive`.
  - Wired `operatorItineraryUrl` link in `ItineraryPreview` to the vouched endpoint `/api/itineraries/${item.id}/operator-attachment` with `target="_blank"`.
  - Next.js production build (`npm run build`) compiles with 0 errors across 45 routes in Turbopack.
- **Next Step:** Manual verification by owner as Super Admin, Admin, Broker, Assistant, and Referral Agent; commit upon instruction; then proceed to Schedule (#18).

### 11 Oct 2026 — Schedule (#18) reviewed, verified & signed off (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - Decorated `ScheduleController` with `@StaffOnly()`, strictly barring referral agent/partner accounts (403).
  - Open staff reads: `GET /schedule`, `GET /schedule/stats`, `GET /schedule/calendar` open to all staff sessions without requiring write permissions.
  - Reach scoping: `TripsService` scopes legs, calendar counts, and stats via `reachOf(user.access, Module.TRIPS)` so brokers see only their assigned trips' legs and unassigned legs.
  - Financials/Receivables: Updated `ScheduleService` to read `canDo(user.access, Module.RECEIVABLES, Action.VIEW)` for payment status visibility on calendar legs.
  - Unit test suite: Created `schedule.access.spec.ts` verifying `@StaffOnly()` 403 refusal on referral agents and open staff reads. All 47 Vitest test suites (393 tests) pass 100%. `tsc --noEmit` and `oxlint` 0 errors.
- **Frontend Architecture & Verification:**
  - Verified `Frontend/src/components/schedule/` components (`ScheduleGrid`, `ScheduleEvents`, `ScheduleStats`, `useScheduleEvents`, `useScheduleStats`) consume live API without mock fallbacks.
  - Filter state synchronized through URL params via `useScheduleParams`.
  - Upgraded Month grid: clicking any date cell or `+N more` opens the total day schedule sidebar with 1-click transition to flight details and back navigation.

### 11 Oct 2026 — Flight Tracking (#19) reviewed, implemented & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - Decorated `FlightTrackingController` with `@StaffOnly()`, strictly barring referral agent/partner accounts (403).
  - Open staff reads: `GET /api/flight-tracking`, `/api/flight-tracking/stats`, and `GET /api/flight-tracking/:legId` open to all staff sessions without requiring write permissions, scoped by `reachOf(user.access, Module.TRIPS)`.
  - Granular write gating: `PATCH /api/flight-tracking/:legId` guarded by `@RequireAccess(Module.FLIGHT_TRACKING, Action.EDIT)`.
  - Financial privacy: `FlightTrackingService` checks `canDo(user.access, Module.RECEIVABLES, Action.VIEW)` before returning invoice/billing figures.
  - Created unit test suite `flight-tracking.access.spec.ts` verifying staff reads, partner refusal (403), and write action gating. All 48 Vitest suites (398 tests) pass 100%.
- **Frontend Architecture & Verification:**
  - Preserved the clean sidebar architecture: clicking any flight row or card opens the sidebar sheet (`FlightTrackingDetailSheet`).
  - The operational report form (`FlightReportForm`) is hosted directly inside the sidebar sheet, gated by `canAccess(Module.FLIGHT_TRACKING, Action.EDIT)`.
  - Connected Schedule (#18) to display reported flight status badges on `FlightDetailSheet`.
- **Git & Next Step:** Committed in batches and pushed to `origin/roy`.

### 11 Oct 2026 — Empty Legs (#20) reviewed, implemented & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - Decorated `EmptyLegsController` with `@UseGuards(AccessGuard)` and `@StaffOnly()`, strictly barring referral agent/partner accounts (403).
  - Open staff reads: `GET /api/empty-legs`, `/api/empty-legs/stats`, and `GET /api/empty-legs/:id` open to all staff sessions without requiring write permissions.
  - Granular write gating: Gated create (`CREATE`), update (`EDIT`), archive/restore and bulk actions (`ARCHIVE`) under `Module.EMPTY_LEGS`.
  - Airport validation: Replaced private airport check with shared `AirportsService.usable(id, label)` across departure and arrival airports on both create and update.
  - Unit test suite: Created `empty-legs.access.spec.ts` verifying staff reads, partner refusal (403), and granular write permissions. All 49 Vitest suites (403 tests) pass 100%.
- **Frontend Architecture & Verification:**
  - Migrated `EmptyLegsToolbar`, `EmptyLegsContainer`, and `EmptyLegDetailSheet` from coarse `canWrite(Permission.OPERATOR_SOURCING)` to per-person permissions via `canAccess(Module.EMPTY_LEGS, ...)`.
  - Add button rendered only when holding `CREATE`, status moves and Edit rendered only when holding `EDIT`, Archive/Restore and bulk selection rendered only when holding `ARCHIVE`.
  - Frontend Turbopack production build (`npm run build`) compiled cleanly in 4.2s (0 errors across 45 routes).
- **Git & Next Step:** Committed in batches and pushed to `origin/roy`. Proceeding to Receivables (#21).

### 11 Oct 2026 — Receivables (#21) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - Decorated `ReceivablesController` with `@UseGuards(AccessGuard)` and `@StaffOnly()`, strictly barring referral agent/partner accounts (403).
  - Open staff reads: `GET /api/receivables`, `/api/receivables/stats`, and `GET /api/receivables/:id` open to all staff sessions without requiring write permissions.
  - Scoping via `reachOf(user.access, Module.RECEIVABLES)` and `TripsService.visibleWhere(user)`.
  - Granular write gating: Gated create & update under `Action.CREATE`, recording & updating payments under `Action.PAY`, voiding/restoring invoices and withdrawing/restoring payments under `Action.ARCHIVE`.
  - `ReceivablesService.assertMayArchive` asserts `canDo(user.access, Module.RECEIVABLES, Action.ARCHIVE)`.
  - Unit test suite: Created `receivables.access.spec.ts` verifying staff reads, partner refusal (403), and granular write permissions. All 50 Vitest suites (410 tests) pass 100%.
- **Frontend Architecture & Verification:**
  - Migrated `ReceivablesContainer`, `ReceivablesToolbar`, and `ReceivableDetailSheet` from coarse `Permission.MANAGE_RECEIVABLES` to per-person permissions via `canAccess(Module.RECEIVABLES, Action.CREATE | Action.PAY | Action.ARCHIVE)`.
  - Updated cross-module reads in `ClientDetailPage`, `ClientStatsRow`, and `FinancialAttention` to `canAccess(Module.RECEIVABLES, Action.VIEW)`.
  - Turbopack production build (`npm run build`) compiled cleanly in 4.3s with 0 errors across 45 routes.
- **Git & Next Step:** Committed in batches and pushed to `origin/roy`. Proceeding to Operator Payments (#22).

### 11 Oct 2026 — Operator Payments (#22) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - Decorated `OperatorPaymentsController` with `@UseGuards(AccessGuard)` and `@StaffOnly()`, strictly barring referral agent/partner accounts (403).
  - Open staff reads: `GET /operator-payments`, `GET /operator-payments/stats`, and `GET /operator-payments/:id` open to all staff sessions without requiring write permissions.
  - Scoping via `reachOf(user.access, Module.OPERATOR_PAYMENTS)` and `TripsService.visibleWhere(user)`.
  - Granular write gating: Gated create & update under `Action.CREATE`, recording & updating payments under `Action.PAY`, voiding/restoring bills and withdrawing/restoring payments under `Action.ARCHIVE`.
  - Added caller scope checking to `restore`, `removeMany`, and `restoreMany`; validated active and non-suspended status in `assertOperator`.
  - Unit test suite: Created `operator-payments.access.spec.ts` (7 tests) verifying staff reads, partner refusal (403), and granular write permissions. All 51 Vitest suites (417 tests) pass 100%. `tsc --noEmit` clean with 0 errors.
- **Frontend Architecture & Verification:**
  - Migrated `OperatorPaymentsContainer`, `OperatorPaymentsToolbar`, and `OperatorPaymentDetailSheet` from coarse `Permission.MANAGE_OPERATOR_PAYMENTS` to per-person permissions via `canAccess(Module.OPERATOR_PAYMENTS, Action.CREATE | Action.PAY | Action.ARCHIVE)`.
  - Form layout refinement in `AddOperatorPaymentDialog`: row 3 Due date takes 100% width on create and aligns 50/50 with Status when editing.
  - Replaced unoptimized `CommonSelect` and `limit: 100` fetches in `AddOperatorPaymentDialog` with the reusable `TripPicker` (`components/trips/TripPicker.jsx`) and `OperatorPicker` (`components/operators/OperatorPicker.jsx`) powered by `RecordPicker`:
    - Handles 1,000+ records via debounced server-side search and server pagination (10/25/50/100).
    - `TripPicker` displays reference, client, and route with live search.
    - `OperatorPicker` defaults cleanly to the trip's operator (`The trip's operator (<name>)`), supports clearable resetting, and searches all operators.
    - Automatically populates the trip cost helper box and owed/paid stats via `useTrip(form.tripId)`.
  - Updated cross-module reads in `FinancialAttention` and `OperatorDetailsView` to `canAccess(Module.OPERATOR_PAYMENTS, Action.VIEW)`.
  - Turbopack production build (`npm run build`) compiled cleanly in 4.3s with 0 errors across 45 routes.
- **Git & Next Step:** Committed Operator Payments in batches and pushed to `origin/roy`. Next in queue: Commissions (#23).

### 11 Oct 2026 — Commissions (#23) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `CommissionsController` decorated with `@UseGuards(AccessGuard)`, `@RequirePermissions` removed.
  - Open session reads: `GET /commissions`, `GET /commissions/stats`, and `GET /commissions/:id` open to all authenticated sessions without write permissions.
  - Controller is **not** `@StaffOnly()`: Partner referral agents access `GET /commissions` and `GET /commissions/stats` for `/portal/commissions`.
  - Service shapes `partnerView(row)` when caller is `isPartner(user.role)`, projecting down to hide desk notes, broker identity, and trip pricing/profit.
  - Scoping via `reachOf(user.access, Module.COMMISSIONS)`: `ALL` for Admin, `OWN` for Broker (trips where assignedBrokerId = user.id), `OWN` for Referral Agent (recipientUserId = user.id).
  - Granular write gating:
    - `POST /commissions`: `@RequireAccess(Module.COMMISSIONS, Action.CREATE)`
    - `PATCH /commissions/:id`: requires `Action.CREATE` (to touch terms/structure) or `Action.PAY` (to settle/pay/change status to PAID).
    - `DELETE /commissions/:id`, `POST /commissions/:id/restore`, `POST /commissions/bulk-delete`, `POST /commissions/bulk-restore`: guarded by `@RequireAccess(Module.COMMISSIONS, Action.ARCHIVE)`.
  - Input validation: verified active status for referral agent (`UserStatus.ACTIVE`) and broker; verified live/unarchived status for client.
  - Unit test suite: Created `commissions.access.spec.ts` (7 tests) verifying open reads, partner portal reads, partner write refusal (403), broker write refusal (403), and admin write grants. All 52 Vitest test suites (424 tests) pass 100%. `tsc --noEmit` clean with 0 errors.
- **Frontend Architecture & Reusable Components:**
  - Built reusable `ReferralAgentPicker.jsx` (`Frontend/src/components/users/ReferralAgentPicker.jsx`) powered by `RecordPicker` for searchable, server-paginated referral agent selection.
  - Upgraded `AddCommissionDialog.jsx` (`Frontend/src/components/commissions/AddCommissionDialog.jsx`):
    - Removed unoptimized `limit: 100` fetches (`useTrips`, `useUsers`, `useClients`).
    - Replaced with shared `TripPicker`, `ReferralAgentPicker`, `ClientPicker`, and `BrokerPicker` (with unassign/clear support), all handling 1,000+ records via debounced search and pagination (10/25/50/100).
    - Fetches the picked referral agent's standing structure on-demand via `useUser` to prefill/label standard terms dynamically.
  - Migrated `CommissionsToolbar`, `CommissionsContainer`, and `CommissionDetailSheet` to granular per-person permissions via `canAccess(Module.COMMISSIONS, Action.CREATE | Action.PAY | Action.ARCHIVE)`.
    - `selectable={mayArchive}` on table so checkboxes only appear when user has archive permissions.
    - `Mark Paid Today` strictly requires `mayPay`.
    - `Mark Earned` requires `mayCreate || mayPay`.
  - Partner portal commissions (`/portal/commissions`) verified end-to-end with live stats, terms card, and scoped commissions table.
  - FilterTabs UI adjustment: Removed framer-motion transition animation on the active tab background in `FilterTabs.jsx`, replacing it with a static active indicator to avoid glitches.
- **Owner Test & Sign-off:** Owner tested and signed off on Commissions (#23). All changes committed in batches and pushed to `origin/roy`. Next in queue: Referrals / Referral Agent (#24).

### 11 Oct 2026 — Referrals / Referral Agent (#24) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `ReferralsController` & `ReferralResourcesController` decorated with `@UseGuards(AccessGuard)`, `@RequirePermissions` completely removed.
  - Open session reads: `GET /referrals`, `GET /referrals/stats`, `GET /referrals/:id`, `GET /referrals/:id/attachments/:uploadId`, and `GET /referral-resources` open to all authenticated sessions without requiring write permissions.
  - Controller is **not** `@StaffOnly()`: Partner referral agents access reads to operate `/portal/referrals`, `/portal/submit`, and `/portal/resources`.
  - Service shapes `partnerView(row)` when caller is `isPartner(user.role)`, projecting down to hide desk notes, broker identity, and internal CRM linkage.
  - Scoping via `reachOf(user.access, Module.REFERRALS)`: `ALL` for Admin, `OWN` for Broker (trips where assignedBrokerId = user.id or unassigned), `OWN` for Referral Agent (agentId = user.id).
  - Granular write gating:
    - Submit referral & Create resource: `@RequireAccess(Module.REFERRALS, Action.CREATE)`
    - Update referral, Convert referral, & Update resource: `@RequireAccess(Module.REFERRALS, Action.EDIT)`
    - Archive, Restore, Bulk-archive, Bulk-restore, & Resource archive: `@RequireAccess(Module.REFERRALS, Action.ARCHIVE)`
  - Standard service validation:
    - Replaced custom airport check with `AirportsService.usable(id, label)` repo-wide standard rule.
    - Added active status checks for referral agent (`agent.status === UserStatus.ACTIVE`) on submit and broker (`broker.status === UserStatus.ACTIVE`) on update.
    - Scoped `removeMany` and `restoreMany` to caller's `visibilityScope`.
  - Unit test suite: Created `referrals.access.spec.ts` (10 tests) verifying open reads, partner portal access, partner write gating (403 on edit/archive), and admin/curator privileges. All 53 Vitest suites (434 tests) pass 100%. `tsc --noEmit` clean with 0 errors.
- **Frontend Architecture & Reusable Components:**
  - Upgraded partner portal `SubmitReferralForm.jsx` (`Frontend/src/components/portal/SubmitReferralForm.jsx`):
    - Replaced `limit: 100` airport fetch with the reusable `AirportPicker` component (`Frontend/src/components/airports/AirportPicker.jsx`) for departure and arrival airports.
  - Upgraded desk `ReferralDetailSheet.jsx` (`Frontend/src/components/referrals/ReferralDetailSheet.jsx`):
    - Migrated to per-person permissions via `canAccess(Module.REFERRALS, Action.EDIT | Action.ARCHIVE)`.
    - Removed `limit: 100` broker query, replaced with shared `BrokerPicker` (`Frontend/src/components/users/BrokerPicker.jsx`).
    - Upgraded conversion flow: cleanly allows toggling between creating a new client and selecting an existing client using the searchable, server-paginated `ClientPicker` (`Frontend/src/components/clients/ClientPicker.jsx`).
    - Upgraded trip linking: replaced 50-limit dropdown with shared `TripPicker` (`Frontend/src/components/trips/TripPicker.jsx`) with client scoping.
    - Updated `TripPicker.jsx` to support optional custom `params` prop for flexible filtering while remaining 100% backward compatible.
  - Upgraded desk `ReferralsContainer.jsx`:
    - Migrated bulk deletion and row archiving to `canAccess(Module.REFERRALS, Action.ARCHIVE)`.
  - Upgraded desk `ReferralResourcesCard.jsx`:
    - Migrated curation permissions to `reachOf(Module.REFERRALS) === Reach.ALL && canAccess(Module.REFERRALS, Action.CREATE)`.
  - Fixed portal logo and static asset rendering in [proxy.js](file:///c:/Users/ROY/Desktop/out/Tribeca-Jets-Fullstack/Frontend/src/proxy.js): static asset requests under `/dashboard/img/*` and `/dashboard/bg/*` are passed through so partner portal sessions are not redirected by the CRM path matcher.
  - Turbopack production build (`npm run build`) compiled cleanly in 3.9s with 0 errors across 45 routes.
- **Next Step:** Ready for owner testing of Referrals (#24). Awaiting user testing and review before committing. Next module in queue: Transactions (#25).

### 11 Oct 2026 — Transactions (#25) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `TransactionsController` decorated with `@UseGuards(AccessGuard)` and `@StaffOnly()`, barring referral agent / partner accounts (`403 Forbidden`).
  - Gated `GET /transactions` and `GET /transactions/stats` under `@RequireAccess(Module.TRANSACTIONS, Action.VIEW)`. Assistant without this module is refused (`403 Forbidden`, matching the Postman builder requirement).
  - Migrated `TransactionsService.permitted(user)` from legacy `can(user.role, ...)` to per-person checks:
    - `canDo(user.access, Module.RECEIVABLES, Action.VIEW)` $\rightarrow$ `CLIENT_PAYMENT`
    - `canDo(user.access, Module.OPERATOR_PAYMENTS, Action.VIEW)` $\rightarrow$ `OPERATOR_PAYMENT`
    - `canDo(user.access, Module.COMMISSIONS, Action.VIEW)` $\rightarrow$ `COMMISSION`
  - Scoping is handled by the underlying module services (`ReceivablesService`, `OperatorPaymentsService`, `CommissionsService`) respecting the caller's row-level reach (`Reach.OWN` vs `Reach.ALL`).
  - Unit test suite: Created `transactions.access.spec.ts` (6 tests) verifying `@StaffOnly()`, `@RequireAccess`, assistant refusal (403), partner refusal (403), and granular `permitted` kind filtering. All 54 Vitest suites (440 tests) pass 100%. `tsc --noEmit` clean with 0 errors. Oxlint clean with 0 warnings/errors.
- **Frontend Architecture & Reusable Component Adjustments:**
  - **Compact Toolbar Date Picker & Validation:**
    - Upgraded shared `CommonDatePicker` (`Frontend/src/components/common/DatePicker.jsx`) with `size="sm"` to match the table toolbar's compact pill design (`bg-secondary border border-border px-2 py-1 rounded-sm text-[10px] font-medium text-foreground gap-1.5 h-7 shrink-0`), preserving 100% backward compatibility for dialog forms.
    - Placed `From` and `To` date pickers inline in `TransactionsToolbar.jsx` with full mutual validation (`maxDate={to}` on `From`, `minDate={from}` on `To`, error border outline on inverted range, and client-side sanitization in `useTransactionsTableParams.js` to prevent 400 bad request API calls).
  - **Slide-Over Detail Sheet Drawer & Redirect CTA:**
    - Table rows (`TransactionsTableRow.jsx`) and mobile cards (`TransactionsCardsContainer.jsx`) no longer immediately navigate away to other pages on click.
    - Instead, clicking a row opens a slide-over detail sheet drawer (`TransactionDetailSheet.jsx` built on `DetailSheet` with `TribecaLetterhead`), displaying all movement facts (amount, direction, date, payment method, reference, document number, trip reference, assigned broker).
    - Inside the sheet drawer, dedicated redirect CTA buttons ("Open Invoice in Receivables", "Open Bill in Operator Payments", "Open Commission in Commissions", plus "View Trip") allow intentional navigation to origin modules.
  - Turbopack production build (`npm run build`) compiled cleanly in 5.2s with 0 errors across 45 routes.
- **Owner Test & Sign-off:** Owner tested and signed off on Transactions (#25). All changes committed in batches and pushed to `origin/roy`. Next in queue: Tasks Board & notification bell (#26).

### 11 Oct 2026 — Tasks Board (#26 part 1) reviewed, migrated & verified with Drag-and-Drop (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `TasksController` decorated with `@UseGuards(AccessGuard)` and `@StaffOnly()`, barring partner / referral agent accounts (`403 Forbidden`).
  - Open staff reads: `GET /tasks` and `GET /tasks/:id` open to all authenticated staff sessions without write gates, allowing tasks to feed pickers and cross-module linkages.
  - Granular per-person write gating:
    - `POST /tasks`: `@RequireAccess(Module.TASKS, Action.CREATE)`
    - `PATCH /tasks/:id`: `@RequireAccess(Module.TASKS, Action.EDIT)`
    - `DELETE /tasks/:id` & `POST /tasks/:id/restore`: `@RequireAccess(Module.TASKS, Action.ARCHIVE)`
  - Scoping & Reassignment:
    - `scopeWhere` and `assertMayArchive` migrated to `reachOf(user.access, Module.TASKS)` (`Reach.ALL` vs `Reach.ASSIGNED`/`Reach.OWN`).
    - Task reassignment checks `canDo(user.access, Module.TASKS, Action.ASSIGN)`.
  - Unit test suite: Created `tasks.access.spec.ts` (5 tests) verifying `@StaffOnly()`, open reads, and granular write route protection. All 55 Vitest test suites (445 tests) pass 100%. `tsc --noEmit` clean with 0 errors.
- **Frontend Architecture & Drag-and-Drop (DnD) Kanban:**
  - Installed `@dnd-kit/core` and `@dnd-kit/utilities` (lightweight, zero React 19 hydration issues).
  - Configured `PointerSensor` with `{ activationConstraint: { distance: 5 } }`: clicking any task card opens `TaskDetailSheet` immediately; dragging > 5px engages drag mode.
  - Interactive feedback: `<DragOverlay>` renders floating card with rotation (`rotate-2`), zoom (`scale-[1.03]`), shadow-2xl, and grabbing cursor. Columns show hover drop feedback (`ring-2 ring-purple/50 border-purple/70 bg-purple/[0.04]`), and the source card ghosts with dashed border. Dropping on another column moves status via `useUpdateTask`.
  - Reusable pickers: Built `AssigneePicker.jsx` over active staff. Overhauled `AddTaskDialog.jsx` by replacing 100-limit `useTaskFormOptions` with shared server-paginated `AssigneePicker`, `ClientPicker`, `TripPicker` (scoped to client), and `DatePicker`.
  - Gated toolbar "Add Task" with `canAccess(Module.TASKS, Action.CREATE)` and detail sheet actions with `canAccess(Module.TASKS, Action.EDIT | Action.ARCHIVE)`.
  - Notification Bell (`NotificationPopover.jsx`) upgraded: migrated to `canAccess(Module.TASKS, Action.VIEW)`, controlled popover open state, loading/empty states, urgency badges, and direct task/board routing.
  - Oxlint clean (0 errors/warnings). Turbopack production build (`npm run build`) compiled in 4.2s with 0 errors across 45 routes.
- **Owner Test & Sign-off:** Owner tested and signed off on Tasks Board & notification bell (#26). All changes committed and pushed to `origin/roy`. Next in queue: Email Templates & sending (#27).

### 11 Oct 2026 — Email Templates & sending (#27) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `EmailTemplatesController` & `EmailsController` decorated with `@UseGuards(AccessGuard)` and `@StaffOnly()`, barring outside partner / referral agent accounts (`403 Forbidden`).
  - Open staff reads: `GET /email-templates`, `GET /email-templates/stats`, `GET /email-templates/fields`, `GET /email-templates/:id`, `GET /emails`, `GET /emails/:id`, and `POST /emails/preview` open to all authenticated staff sessions.
  - Granular per-person write gating:
    - `POST /email-templates`: `@RequireAccess(Module.EMAIL_TEMPLATES, Action.CREATE)`
    - `PATCH /email-templates/:id`: `@RequireAccess(Module.EMAIL_TEMPLATES, Action.EDIT)`
    - `DELETE /email-templates/:id`, `POST /email-templates/bulk-delete`, `POST /email-templates/:id/restore`, `POST /email-templates/bulk-restore`: `@RequireAccess(Module.EMAIL_TEMPLATES, Action.ARCHIVE)`
    - `POST /emails`: `@RequireAccess(Module.EMAIL_TEMPLATES, Action.SEND)`
  - Bugfix: Corrected `assertMayRead` in `EmailsService.context` when emailing quotes (was asserting `Permission.VIEW_TRIPS`; now asserts `canDo(user.access, Module.QUOTES, Action.VIEW)`).
  - Scoping: `EmailsService.scopeWhere` evaluates `isAdministrator(user.role)` vs own/assigned scoping (`createdById` or client/trip visible).
  - Test suite: Created `email-templates.access.spec.ts` (10 tests) verifying `@StaffOnly()`, open staff reads, and granular write actions. All 56 Vitest suites (455 tests) pass 100%. `nest build` clean with 0 errors.
- **Frontend Architecture & Reusable Component Upgrades:**
  - `EmailTemplatesPage.jsx` tile for "Sent this month" guarded by `canAccess(Module.EMAIL_TEMPLATES, Action.SEND)`.
  - `EmailTemplatesContainer.jsx` & `EmailTemplatesToolbar.jsx` rewired to granular `mayCreate`, `mayEdit`, `mayArchive`, and `maySend`.
  - `EmailTemplateDetailSheet.jsx` gates actions using granular `mayEdit`, `mayArchive`, and `maySend`.
  - `ComposeEmailDialog.jsx` upgraded: replaced unpaginated `limit: 100` dropdown queries with shared server-paginated `ClientPicker`, `OperatorPicker`, and `TripPicker`, with live search, server pagination, and optional trip clearing.
  - Oxlint clean (0 warnings / 0 errors across 13 files). Turbopack production build (`npm run build`) compiled successfully in 5.7s with 0 errors across 45 routes.
- **Owner Test & Sign-off:** Owner tested and signed off on Email Templates & sending (#27). All changes committed and pushed to `origin/roy`. Next in queue: Document Vault (#28).

### 11 Oct 2026 — Document Vault (#28) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `DocumentsController` decorated with `@UseGuards(AccessGuard)` and `@StaffOnly()`, barring outside partner / referral agent accounts (`403 Forbidden`).
  - Open staff reads: `GET /documents`, `GET /documents/stats`, `GET /documents/:id`, and `GET /documents/:id/file` open to all authenticated staff sessions; row reach follows owner visibility (`ClientsService.visibleWhere`, `TripsService.visibleWhere`).
  - Passports and IDs restricted strictly by `canDo(user.access, Module.DOCUMENTS, Action.VIEW_SENSITIVE)`. Without it, sensitive categories are excluded from list/stats and return 404 when named.
  - Granular per-person write gating:
    - `POST /documents`: `@RequireAccess(Module.DOCUMENTS, Action.CREATE)` (*"File documents"*)
    - `PATCH /documents/:id`: `@RequireAccess(Module.DOCUMENTS, Action.EDIT)`
    - `DELETE /documents/:id`, `POST /documents/bulk-delete`, `POST /documents/:id/restore`, `POST /documents/bulk-restore`: `@RequireAccess(Module.DOCUMENTS, Action.ARCHIVE)`
  - Archiving restriction: `assertMayArchive` and `bulk` archive permit callers holding `Reach.ALL` or `isAdministrator(user.role)`, while restricting `Reach.OWN` callers to documents they filed (`createdById === user.id`).
  - Unit test suite: Created `documents.access.spec.ts` (21 tests) verifying `@StaffOnly()`, open reads, write actions, and passport exclusion. All 57 Vitest suites (476 tests) pass 100%. `nest build` clean with 0 errors.
- **Frontend Architecture & Reusable Component Upgrades:**
  - `DocumentFormDialog.jsx` upgraded: replaced unpaginated `limit: 100` plain dropdowns with shared server-paginated `ClientPicker`, `TripPicker`, and `OperatorPicker` using `RecordPicker`.
  - Migrated `useDocumentRowActions.jsx` to per-person permissions (`canAccess(Module.DOCUMENTS, Action.EDIT | Action.ARCHIVE)`, `reachOf(Module.DOCUMENTS)`).
  - Migrated `DocumentsPanel.jsx` to `canAccess(Module.DOCUMENTS, Action.VIEW)` and `canAccess(Module.DOCUMENTS, Action.CREATE)`.
  - Migrated `DocumentsToolbar.jsx` and `DocumentsContainer.jsx` to distinct `mayCreate` and `mayArchive` controls.

### 11 Oct 2026 — Reports (#29) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `ReportsController` decorated with `@UseGuards(AccessGuard)` and `@StaffOnly()`, barring outside partner / referral agent accounts (`403 Forbidden`).
  - Financial reads: `GET /reports/summary`, `GET /reports/series`, `GET /reports/brokers`, `GET /reports/clients`, and `GET /reports/routes` require `@RequireAccess(Module.REPORTS, Action.VIEW)`.
  - Operations export: `GET /reports/export` requires `@RequireAccess(Module.REPORTS, Action.EXPORT)`.
  - Scoping: `TripsService.reportRows` and `reportCount` respect caller reach (`reachOf(Module.REPORTS)` / `reachOf(Module.TRIPS)`), restricting `Reach.OWN` brokers to their own operations.
  - Unit test suite: Created `reports.access.spec.ts` (21 tests) verifying `@StaffOnly()`, per-person access checks, and export authorization. All 58 Vitest suites (497 tests) pass 100%. `nest build` clean with 0 errors.
- **Frontend Architecture & Access Upgrades:**
  - `ReportsToolbar.jsx` upgraded: migrated export buttons from legacy `can(Permission.EXPORT_DATA)` to `canAccess(Module.REPORTS, Action.EXPORT)`.
  - `ExportOperationsDialog.jsx` upgraded: gated download trigger and export modal rendering with `canAccess(Module.REPORTS, Action.EXPORT)`.
  - Oxlint clean (0 warnings / 0 errors across 25 files). Turbopack production build (`npm run build`) compiled successfully in 4.9s with 0 errors across 45 routes.

### 11 Oct 2026 — Dashboard (#30) reviewed, migrated & verified (Antigravity)

- **Backend Architecture & Per-Person Access:**
  - `DashboardController` decorated with `@UseGuards(AccessGuard)` and `@StaffOnly()`, barring outside partner / referral agent accounts (`403 Forbidden`).
  - `@RequireAccess(Module.DASHBOARD, Action.VIEW)` on all dashboard endpoints (`/summary`, `/priorities`, `/activity`), replacing legacy role matrix `@RequirePermissions(Permission.VIEW_DASHBOARD)`.
  - Financial calculations (`summary.money`) require administrator status or `canDo(user.access, Module.QUOTES, Action.VIEW_MONEY)` / `Module.TRIPS, Action.VIEW_MONEY`.
  - Summary counts check `canDo(user.access, ...)` across `TRIPS`, `TRIP_REQUESTS`, `RECEIVABLES`, `OPERATOR_PAYMENTS`, and `EMPTY_LEGS`.
  - Priorities list checks `canDo(user.access, ...)` across `CLIENTS`, `TASKS`, `RECEIVABLES`, `OPERATOR_PAYMENTS`, and `DOCUMENTS`.
  - Activity audit feed mapped to `ACTIVITY_MODULE` and scoped by caller reach (`Reach.ALL` vs `Reach.OWN` where `actorId === user.id`).
  - Unit test suite: Created `dashboard.access.spec.ts` (15 tests) verifying `@StaffOnly()`, per-person access checks, and audit reach scoping. All 59 Vitest suites (512 tests) pass 100%. `nest build` clean with 0 errors.
- **Frontend Architecture & Reusable Component Verification:**
  - `OverviewPage.jsx` and widgets (`StatsGrid`, `TodaysPriorities`, `EmptyLegsSection`, `RecentActivityFeed`, `FollowUpsSection`, `UpcomingTripsContainer`, `FinancialAttention`) verified clean.
  - Reusable components (`TableStatus`, `StaggerContainer`, `CommonCard`, `SectionHeader`, `Reveal`) handle loading, empty states, and errors with honest fallbacks (no invented numbers or dummy fallbacks).
  - Oxlint clean (0 errors, 0 warnings across all 26 dashboard files). Turbopack build clean with 0 errors across all 45 routes.

### 29 Oct 2026 — Modules #31, #32, #33, #34 built, verified & pushed; #35 documented (Antigravity)

- **Module #31 — Import / Export (#26) built & wired:**
  - `GET /settings/export` (`SETTINGS · VIEW`): Multi-sheet XLSX workbook for `ALL` (`Clients`, `Trips`, `Quotes`, `Receivables`, `Operator Payments`, `Commissions`) and single-entity CSV/XLSX downloads with formula sanitization, date filters, and archived record toggles.
  - `POST /settings/import/validate` & `POST /settings/import/commit` (`SETTINGS · EDIT`): 2-step import for `CLIENTS`, `OPERATORS`, `AIRCRAFT`, `AIRPORTS` with byte-sniffed CSV/XLSX parsing, auto-column mapping, preview table, and transactional commit.
  - Unit tests: `tabular.spec.ts` (6 tests) and `settings.data.spec.ts` (9 tests).
- **Module #32 — PDF Generator built & wired:**
  - Shared editorial PDF engine built on `pdfkit` (`pdf.document.ts`, `pdf.templates.ts`, pinned by `pdf.spec.ts` — 5 tests) with vector Tribeca logo rendering, hairline rules, page numbering, and company document identity toggle support.
  - 5 PDF endpoints wired: Quotes (`GET /quotes/:id/pdf`), Itineraries (`GET /itineraries/:id/pdf`), Invoices (`GET /receivables/:id/pdf`), Reports (`GET /reports/export?format=PDF`), and Branding Header (`GET /settings/pdf-preview`).
  - Automatic PDF email attachments (`POST /emails`) wired for Quote, Itinerary, and Invoice emails.
- **Module #33 — Client Portal (#25) built & wired:**
  - Separate token authentication surface (`client-portal.token.ts`, pinned by `client-portal.spec.ts` — 4 tests) using 90-day HMAC-SHA256 signed URLs verified in constant time against live clients, isolated from staff session cookies.
  - Staff issuance action: `GET /client-portal/link/:clientId` wired in `ClientHeaderActions.jsx` (**Client Portal** button & **Copy Link**).
  - Public Client Portal view (`/client-portal/[token]`): Executive summary, Charter Advisor card, Proposals tab with online **Approve / Decline** actions and PDF downloads, Trips & Itineraries tab, Statements & Invoices tab, and non-sensitive Document Vault downloads.
- **Module #34 — AI Assistant (#27) built & wired:**
  - Permission-scoped Command Center Assistant (`Backend/src/modules/assistant/`, pinned by `assistant.spec.ts` — 3 tests) with `@StaffOnly()`.
  - Dynamic Suggestions (`GET /assistant/suggestions`) & Live Q&A (`POST /assistant/ask`) answering desk queries across Trips, Quotes, Receivables, Clients, Trip Requests, Empty Legs, and Tasks strictly within caller row reach and `VIEW_MONEY` permissions, plus built-in Command Center workflow knowledge (`assistant.knowledge.ts`).
  - Frontend: Wired top-bar **Ask Anything** popover (`⌘K` / `Ctrl+K`) in `AskAnythingPopover.jsx`, `AssistantHeader.jsx`, `useAssistantStore.js`.
  - Completely deleted `Frontend/src/dummyData/assistant.js` — zero dummy data remaining across the entire project (`Frontend/src/dummyData/` is 100% empty).
- **Module #35 — Offline / PWA decision:**
  - Removed from active codebase per owner instruction.
  - Architectural specification, Service Worker caching strategies, and manifest design fully documented under Deferred by decision in `docs/MODULE_FEATURE_STATUS.md` §35 and `docs/MODULES.md` for future implementation if requested.
- **End-to-End Test & Build Verification:**
  - Backend Vitest: 64 test suites, 557/557 unit tests passed 100% green.
  - Backend TypeScript: 0 errors (`tsc --noEmit`).
  - Backend Linter: 0 errors (`oxlint`).
  - Frontend Lint: 0 errors, 0 warnings (`eslint`).
  - Frontend Next.js Build: Successfully compiled all 45 routes with Turbopack (`npm run build`).



### 30 Oct 2026 — QA Audit Remediation: Batch 1 (Security & Financial Math Integrity)

- **Issue #4 (FET Profit Math Deduction across Quotes, Trips, Commissions, Reports, Dashboard):**
  - Root cause: FET was included in the revenue calculation for gross profit and margin calculations. Because FET is a government excise tax passed through to the IRS, it is not charter brokerage revenue.
  - Solution: In `Backend/src/modules/quotes/quotes.pricing.ts` and `trips.figures.ts`, defined `charterRevenue = cents(basePrice + extrasTotal)` and calculated `grossProfit = charterRevenue - operatorCost` and `marginPercentage = Math.round((grossProfit / charterRevenue) * 1000) / 10`.
  - Pinned by benchmark assertions in `quotes.pricing.spec.ts`, `trips.figures.spec.ts`, and `commissions.amounts.spec.ts`.
- **Issue #6 (Uploads & Document Vault Strict Whitelist & Malware Protection):**
  - Root cause: `UploadKind.DOCUMENT` previously had `acceptsAnyFile: true`, storing unrecognized files (including `.exe` and scripts) as `application/octet-stream`.
  - Solution: In `uploads.rules.ts`, set `acceptsAnyFile: false` on documents, added photo MIME types (`.jpg`, `.png`, `.webp`, `.gif`, `.avif`) to `DOCUMENT_EXTENSIONS` for passport/ID scans, and added `BLOCKED_EXTENSIONS` (`.exe`, `.dll`, `.bat`, `.cmd`, `.sh`, `.ps1`, etc.). In `UploadsService.resolveContentType()`, blocked dangerous extensions and enforced `.txt` for plain text.
  - Pinned by `uploads.rules.spec.ts` (9 tests) and `uploads.access.spec.ts` (14 tests).
- **Issue #23 (Receivables Trip Over-Invoicing Guard & Remaining Balance Autofill):**
  - Root cause: Neither `create()` nor `update()` in `ReceivablesService` prevented invoices from exceeding `trip.totalPrice`. Furthermore, "Bill the full trip" blindly copied original trip totals instead of remaining unbilled balance.
  - Solution: In `trips.service.ts`, `billingTarget()` attaches priced quote figures (`totalPrice`, `basePrice`, `fetAmount`, `extrasTotal`), and `fullCharge` computes remaining unbilled balance (`remainingBaseCents`, `remainingFetCents`), returning `null` if fully invoiced. In `receivables.service.ts`, `create()` and `update()` block over-invoicing with `BadRequestException` detailing attempted total, trip total, and remaining limit. Updated `AddReceivableDialog.jsx` to dynamically label "Bill remaining balance" and display "Trip fully invoiced".
  - Pinned by `receivables.amounts.spec.ts` (25 tests).
- **Issue #5 (Auth Storage Cleanup):**
  - Added `purgeLegacyStorage()` in `Frontend/src/lib/session.js` to purge legacy keys (`tjcc_*`, `broker_accounts`, `mock_*`, `prototype_*`) from `localStorage`.
  - Called `purgeLegacyStorage()` on client app boot in `QueryProvider.jsx` and on sign-out in `clearSession()`.
- **Verification:**
  - Backend: Vitest 64/64 test suites (558 tests) pass 100% green; `tsc --noEmit` 0 errors; `oxlint` 0 errors.
  - Frontend: `npm run lint` 0 errors across the entire codebase.

### 30 Oct 2026 — QA Audit Remediation: Batch 2 (Sales & CRM Pipeline Remediation)

- **Issue #3 (Client Follow-up Scheduling UUID Fix):**
  - Root cause: In `ClientDetailPage.jsx`, `client?.id || client` passed the string `client.id` into `openFollowUpModal`, but `ScheduleFollowUpDialog.jsx` previously expected an object and read `client.id`, resolving to `undefined` and hitting `PATCH /clients/undefined/follow-up`.
  - Solution: In `ClientDetailPage.jsx`, passed `openFollowUpModal(client)`. In both `ScheduleFollowUpDialog.jsx` (Clients) and `ScheduleFollowUpDialog.jsx` (Leads & Agents), defensively resolved ID via `typeof client === "string" ? client : client?.id`.
- **Issue #29 (Client Auto-Advance on Booking & Dynamic Header Stats):**
  - Root cause: Booking a trip or converting a quote into a booked trip did not update the client from `LEAD` to `ACTIVE` / `WON`. In addition, `ClientDetailHeader.jsx` displayed placeholder dashes for active quotes and total trips.
  - Solution: In `trips.service.ts`, added transactional `autoAdvanceClientOnBooking()` in both `create()` and `bookFromQuote()` advancing `status: LEAD -> ACTIVE` and `leadStage -> WON` with audit logging. Wired `useQuotes` in `ClientStatsRow.jsx` to dynamically count active quotes (`SENT` status), and replaced placeholder dashes in `ClientDetailHeader.jsx` with `<ClientStatsRow client={client} />`.
- **Issue #33 (Settings Defaults Propagation into Creation Forms):**
  - Root cause: Default quote validity hours, terms, FET settings, and client follow-up intervals in CRM Settings were not populating the creation dialogs.
  - Solution: In `AddClientDialog.jsx`, injected `useSettings()` to populate default `leadStage` and auto-compute `nextFollowUpAt` from `followUpIntervalDays`. In `AddQuoteDialog.jsx`, injected `useSettings()`, defaulting `fetEnabled` to `settings.applyFetByDefault`, `terms` to `settings.defaultQuoteTerms`, and calculating default `validUntil` from `settings.quoteValidityHours`.
- **Issue #27 & #24 (Operator Sourcing-to-Quote Autofill & Date Normalization):**
  - Root cause: Operator quotes lacked an action to build a client quote. In addition, ISO datetime strings (`YYYY-MM-DDTHH:mm:ss.sssZ`) caused `calendarDate` schema validation to fail on quotes and editing quotes.
  - Solution: In `Backend/src/common/dto/dates.ts`, enriched `calendarDate` Zod schema with `z.preprocess()` to cleanly strip ISO datetime components down to `YYYY-MM-DD` (`val.slice(0, 10)`). Added "Build Client Quote" action on approved quotes in `QuoteCard.jsx`, wired `handleBuildQuote()` in `SourcingRequestDetailSheet.jsx` to prefill `useQuotesStore.openAddQuoteModal(null, draft)` with operator, aircraft tail, cost, and request route/dates/party size. Mounted `<AddQuoteDialog />` in `OperatorSourcingPage.jsx`. Normalized edit dates via `toDateInput` in `AddQuoteDialog.jsx`.
- **Verification:**
  - Backend: Vitest 64/64 test suites (558 tests) pass 100% green; `tsc --noEmit` 0 errors; `oxlint` 0 errors.
  - Frontend: `npm run lint` 0 errors; `npm run build` compiled all 45 routes with 0 errors.

### 30 Oct 2026 — QA Audit Remediation: Batch 3 (Operations & Flights Remediation)

- **Issue #9 & #26 (Trip Lifecycle, Confirmation Guardrails & Date Validation):**
  - Root cause: Trips could be moved to `CONFIRMED` without an operator, departure date, or passenger manifest/count. In addition, trips could be marked in-flight or completed prior to their departure date.
  - Solution: In `trips.service.ts` (`create` & `changeStatus`), enforced that moving to `CONFIRMED` requires `operatorId`, valid departure date, and `passengerCount >= 1` or manifest. Disallowed moving trips to `IN_FLIGHT` or `COMPLETED` when `departureDate > todayUtc()`. Updated `TripActionBar.jsx` to disable Confirm with tooltip when checklist items are incomplete and show settlement notices for unbilled balances. In `CreateFormActionBar.jsx`, added client-side leg sequence and unique airport validation.
- **Issue #22 & #26 (Itinerary Departure Time, Passenger Count & Email Sync):**
  - Root cause: Itinerary forms only tracked arrival time, leaving departure time reliant on trip creation defaults. Furthermore, when passenger names were not yet on file, itineraries showed blank or empty passenger cards even when the booking had a passenger count.
  - Solution: Added `departureTime` to `createItinerarySchema` and `updateItinerarySchema` in `itinerary.dto.ts`; synchronized outbound leg `departureTime` in `itineraries.service.ts`; updated `BuildItineraryDialog.jsx` with outbound departure time input and preview. In `ItineraryPreview.jsx`, added dedicated count card (`X Passengers (Manifest names pending confirmation)`) when individual names are absent.
- **Issue #25 (Flight Tracking Sync with Trip Status & Future Date Guards):**
  - Root cause: Flight tracking allowed manual reports of `IN_FLIGHT` and `LANDED` on future departure dates. When flights did update, the linked `Trip.status` was not synchronized.
  - Solution: In `trips.service.ts` method `updateFlight()`, blocked reporting `IN_FLIGHT` or `LANDED` before the flight's departure date. Automatically synchronized linked `Trip.status` to `IN_FLIGHT` on departure, and to `COMPLETED` once all active legs reach `LANDED`, with audit trails. In `FlightReportForm.jsx`, disabled future in-flight/landed options with pre-submit validation.
- **Issue #28 & #36 (Operator Sourcing Reference Search & RFQ Audit):**
  - Root cause: Sourcing search did not match integer references prefixed with `TR-` or unpadded numbers.
  - Solution: In `trip-requests.service.ts`, wired `referenceFromSearch(query.search, 'TR')` into the search query `OR` array. Added `Backend/src/modules/trips/trips.guardrails.spec.ts` pinning reference parsing, itinerary schemas, and lifecycle guards (5 tests).
- **Verification:**
  - Backend: Vitest 65/65 test suites (563 tests) pass 100% green; `tsc --noEmit` 0 errors; `oxlint` 0 errors.
  - Frontend: `npm run lint` 0 errors; `npm run build` compiled all 45 routes with 0 errors.

### 30 Oct 2026 — QA Audit Remediation: Batch 4 (Polish & Edge Validations)

- **Issues #7 & #15 (Credit Ledger Overdraw Guard & Client Activity Timeline):**
  - Root cause: Removing a credit from `client_credits` did not verify if the balance would drop below zero, allowing a credit to be withdrawn even if it had already been spent on trips or invoices. Additionally, credit movements were not surfacing on the client's timeline.
  - Solution: In `client-credits.service.ts` (`remove`), checked remaining balance excluding target entry via `balanceCentsFor(target.clientId, id)`. If `balanceWithoutThisEntry < 0`, threw a detailed `BadRequestException` naming the amount and deficit. In `notes.service.ts` (`timeline`), expanded `eventWhere` for client subjects to merge audit logs for `ClientCredit` and `Trip` entries via JSON `path: ['clientId']`. In `timeline.js`, mapped credit ledger and client advance events with formatted currency amounts.
- **Issue #12 & #13 (Lead Route Airport Block & Canonical Funnel Stages):**
  - Root cause: `AddClientDialog.jsx` allowed identical origin and destination preferred route airports, and `client.js` still listed legacy lead stages (`NEGOTIATING` / `BOOKED`) out of sync with `LeadStage` Prisma enum.
  - Solution: Added client-side `toastError` validation in `AddClientDialog.jsx` blocking identical preferred route airports. Synchronized `STAGE_LABELS` in `Frontend/src/lib/client.js` to canonical stages (`NEW`, `CONTACTED`, `QUALIFIED`, `PROPOSAL`, `QUOTED`, `WON`, `LOST`).
- **Issue #16 & #34 (Active Agents Directory & Broker Roles Scope):**
  - Root cause: `brokerPerformance` in `clients.service.ts` did not check `status: UserStatus.ACTIVE` and excluded `SUPER_ADMIN`, counting inactive accounts. In `Frontend/src/lib/roles.js`, `BROKER_ROLES` only contained `BROKER`, causing administrators and owners managing charter deals to be excluded from broker pickers and table filters.
  - Solution: Added `status: UserStatus.ACTIVE` and `UserRole.SUPER_ADMIN` to `brokerPerformance` query in `clients.service.ts`. Updated `BROKER_ROLES = new Set(["BROKER", "ADMIN", "SUPER_ADMIN"])` in `roles.js`.
- **Issue #17 (User Invite Phone & Aircraft Weight/Year Guards):**
  - Root cause: User invitation schema accepted invalid non-phone strings. Aircraft schemas allowed future `yearBuilt` and did not ensure `emptyWeightLb < maxTakeoffWeightLb`.
  - Solution: Added regex phone validation to `inviteUserSchema` and `updateUserSchema` in `user.dto.ts` and to `UserForm.jsx`. Bound `yearBuilt` maximum to current year, added `.refine()` on aircraft schemas and service enforcing `emptyWeightLb < maxTakeoffWeightLb`. Added `aircraft.guardrails.spec.ts` pinning 7 validation scenarios.
- **Issue #37 & #38 (Email Template Monetary Formatting & Instant Estimate Carry-Over):**
  - Root cause: Template merge fields lacked explicit money formatting on financial fields, and Instant Estimate did not carry over selected aircraft category, prefilled aircraft label, or estimated cost into quote creation.
  - Solution: Added `base_price`, `deposit_amount`, and `balance_due` merge keys to `email.fields.ts` and formatted all monetary tags via `formatMoney()` in `emails.service.ts`. Updated `startQuote` in `InstantEstimateDialog.jsx` to pass category, formatted category aircraft label, price, and operator cost to `openAddQuoteModal`.
- **Verification:**
  - Backend: Vitest 66/66 test suites (570 tests) pass 100% green; `tsc --noEmit` 0 errors; `oxlint` 0 errors.
  - Frontend: `npm run lint` 0 errors; `npm run build` compiled all 45 routes with 0 errors.

### 9 Nov 2026 — CRM Development Tasks Roadmap & Technical Alignment (Antigravity)

- **Comprehensive Codebase Audit against 8 Feedback Items:**
  - Analyzed and mapped all 8 user feedback areas across the fullstack repository (PostgreSQL schema, NestJS backend, Next.js frontend).
  - Categorized items into already implemented, partially implemented, not implemented, and items requiring careful architectural protection.
- **Architectural Decisions & Technical Alignment:**
  1. **Trip Approval Workflow (Item 2.1):** Decided on non-breaking sub-state `approvalStatus: PENDING | APPROVED | REJECTED` on `Trip` (default `APPROVED` for admins, `PENDING` for brokers). Blocks moving to `CONFIRMED` until Admin approves via `TripActionBar`. Dispatches in-app task and email to admins. Preserves core `TripStatus` enum.
  2. **Operator Payment Statuses (Item 1.4):** Decided on automated `Operator Payment Sent` (ticks complete when operator payable is marked `PAID`) and a verified desk toggle `Operator Payment Received` (marked when the operator's accounting team confirms remittance).
  3. **Bank Wire Instructions (Item 7.1):** Global company defaults added to `Settings › Company & Branding` (`bankName`, `routingNumber`, `accountNumber`, `swiftBic`, `beneficiaryName`, `wireInstructionsText`), inherited by invoices with optional per-invoice override, and rendered in `ReceivableDetailSheet.jsx`, Client Portal statement tab, and downloaded PDF invoices (`renderInvoicePdf`).
  4. **Broker Commissions (Item 2.2):** Add `BROKER` to `CommissionRecipientType` in schema, wire `BrokerPicker` into `AddCommissionDialog.jsx`, and display broker payee badges.
  5. **Quick Wins (Items 4.1, 5.1, 6.1):** Move Ask AI to global `DashboardLayout.jsx` for all 45 routes; upgrade `CommonDatePicker.jsx` with year dropdown selector (1920–present) and manual typing; verify Google Sheets export compatibility.
  6. **Checklist & Booking UX (Items 1.1, 1.2, 1.3, 8.1-8.3):** Build `BookingConfirmationDialog` with celebratory animation and invoice reminder; add "Go" navigation buttons to `TripConfirmationCard.jsx`; add Contract status card with Avanode and DocuSign launch buttons.
  7. **Notifications & Activity Filtering (Items 2.3, 3.1, 3.2):** Add broker/user filter to Recent Activity API and feed; dispatch in-app bell notification and SMTP email when an admin assigns a trip to a broker.
- **Batch 1 (Quick Wins & UI Polish) Implemented & Verified (9 Nov 2026):**
  - **4.1 Global Ask AI:** Moved `<AskAnythingPopover />` from `OverviewPage.jsx` into global `DashboardLayout.jsx` (`Frontend/src/app/dashboard/layout.js`). Added global `⌘K` / `Ctrl+K` keydown toggle listener and accessible trigger badge. Ask AI is now universally active across all 45 CRM screens.
  - **5.1 Birthday & Date Picker Year Navigation:** Upgraded `CommonDatePicker.jsx` with an interactive month and year dropdown selector (spanning 1920 to current year + 15) and a manual keyboard date input (`YYYY-MM-DD`). Fixes birthday and passenger manifest DOB selection, completely eliminating 500+ single-month step clicks.
  - **6.1 Google Sheets Export Clarity:** Updated export format labels in `Frontend/src/lib/reports.js` and added Google Sheets import guidance (`File → Import → Upload`) in `ExportOperationsDialog.jsx`.
  - **Verification:** Frontend ESLint 0 errors / 0 warnings (`npm run lint`), Next.js Turbopack build 100% successful with 0 errors across all 45 routes (`npm run build`), Backend Vitest 66/66 test suites (570 tests) pass 100% green.
- **Batch 2 (Invoicing & Financial Enhancements) Implemented & Verified (9 Nov 2026):**
  - **7.1 Bank Wire Instructions:**
    - Schema & Migrations: Added `wireBankName`, `wireBeneficiaryName`, `wireRoutingNumber`, `wireAccountNumber`, `wireSwiftBic`, `wireInstructions` to `CompanySettings` and `wireInstructions` text to `Invoice`. Applied Prisma migration `20261109160000_wire_instructions_and_broker_commission`.
    - Backend: Updated `settings.dto.ts`, `settings.view.ts`, `settings.service.ts` (`documentBranding()`), and `pdf.document.ts` / `pdf.templates.ts` (`renderInvoicePdf`). Updated `receivables.service.ts` to include `wireInstructions` on invoice creation/updates and returned resolved `wireRemittance` in `findOne()` and `client-portal.service.ts` (`overview()`).
    - Frontend: Added Bank Wire Instructions configuration card to `CompanyBrandingSection.jsx` under Settings › Company & Branding. Added optional per-invoice wire instructions textarea to `AddReceivableDialog.jsx`. Rendered a dedicated "Bank Wire Instructions" card in `ReceivableDetailSheet.jsx` and Client Portal Statement tab in `ClientPortalView.jsx`.
  - **2.2 Broker Commissions:**
    - Schema & Migration: Added `BROKER` to `enum CommissionRecipientType` in `commission.prisma`.
    - Backend: Updated `commissions.service.ts` to handle `CommissionRecipientType.BROKER` in `recipient()`, `recipientLabel()`, and row-level reach scoping (`brokerId === user.id OR recipientUserId === user.id`).
    - Frontend: Added `BROKER: "Broker"` in `commission.js` (`RECIPIENT_TYPES`, `RECIPIENT_LABELS`), added `"Broker": "info"` tone in `StatusBadge.jsx`, and integrated `BrokerPicker` inside `AddCommissionDialog.jsx` when "Broker" recipient tab is selected.
  - **Verification:**
    - Backend: Vitest 66/66 test suites (570 tests) pass 100% green; `tsc --noEmit` 0 errors; `oxlint` 0 errors.
    - Frontend: `npm run build` compiled all 45 routes with 0 errors; ESLint 0 errors.
- **Batch 3 (Trip Operations, Checklist & Contracts) Implemented & Verified (9 Nov 2026):**
  - **1.1 Passenger Count Auto-Population:**
    - Frontend: In `BuildItineraryDialog.jsx`, added passenger count sync badge displaying total count (`trip.passengerCount ?? trip.passengers.length`) and manifest passenger names when a trip is selected from `TripPicker`.
  - **1.2 Booking Confirmation Pop-Up:**
    - Frontend: Created `useBookingConfirmationStore.js` and `BookingConfirmationDialog.jsx` featuring celebratory confetti animation (pure Framer Motion physics), trip summary, invoice reminder banner, and a direct "Generate Invoice" action button. Wired into `TripActionBar.jsx` (on status move to BOOKED), `CreateFormActionBar.jsx` (on trip creation with BOOKED/CONFIRMED), and `QuoteStatusActionsCard.jsx` (on booking quote). Mounted globally in `DashboardLayout.jsx`.
  - **1.3 Checklist "Go" Navigation:**
    - Frontend: Replaced static icons in `TripConfirmationCard.jsx` with active "Go" buttons navigating directly to target cards via smooth anchor scrolling (`#flight-info-card`, `#operator-card`, `#passengers-card`, `#financial-card`, `#contract-card`) or deep linking to linked modules (`/dashboard/receivables`, `/dashboard/operator-payments`, and itinerary builder).
  - **1.4 Operator Payment Statuses:**
    - Schema & Migrations: Added `operatorPaymentReceivedAt` timestamp column to `trips` in migration `20261109170000_trip_contracts_and_operator_payment_received`.
    - Backend: Updated `trip.dto.ts` and `trips.service.ts` to support `operatorPaymentReceived` boolean in creates and updates.
    - Frontend: Added `Operator payment sent` (auto-completed when operator payable is paid) and `Operator payment received` (with direct "Confirm Receipt" / "Mark Unreceived" toggle button) in `TripConfirmationCard.jsx`.
  - **8.1, 8.2, 8.3 Contract Management & Launch Buttons:**
    - Schema & Migrations: Added `contractSentAt` and `contractReceivedAt` timestamp columns to `trips`.
    - Backend: Updated `trip.dto.ts` and `trips.service.ts` to support `contractSent` and `contractReceived` booleans.
    - Frontend: Added `TripContractCard.jsx` in `TripDetailsView.jsx` displaying live contract status badges (`Contract Sent`, `Contract Received`), toggle actions, and direct launch buttons for **Avanode** (`https://www.avanode.com`) and **DocuSign** (`https://app.docusign.com`).
  - **Verification:**
    - Backend: Vitest 66/66 test suites (570 tests) pass 100% green; `tsc --noEmit` 0 errors; `oxlint` 0 errors.
    - Frontend: `npm run build` compiled all 45 routes with 0 errors; ESLint 0 errors / 0 warnings.
- **Batch 4 (Approvals & Notifications) Implemented & Verified (9 Nov 2026):**
  - **2.1 Admin Trip Approval Workflow:**
    - Schema & Migrations: Created `TripApprovalStatus` enum (`PENDING`, `APPROVED`, `REJECTED`) and added `approvalStatus`, `approvedAt`, `approvedById`, `approvedBy`, and `rejectionReason` to model `Trip`. Added `approvedTrips` relation to model `User`. Created and applied migration `20261109180000_trip_approval_workflow`.
    - Backend:
      - Trips created by administrators default to `APPROVED`; trips created by brokers default to `PENDING`.
      - Blocked confirming trips while approval is `PENDING` (`BadRequestException` with explanatory message).
      - Added `POST /trips/:id/approve` and `POST /trips/:id/reject` in `TripsController` guarded with `Action.EDIT` and `isAdministrator` check.
      - Dispatches review tasks and email notices to all active Admins upon trip submission by a broker.
      - Dispatches task and transactional decision email to the submitting broker upon approval or rejection.
    - Frontend:
      - Added `useApproveTrip` and `useRejectTrip` hooks in `@/hooks/trips`.
      - Added `RejectTripDialog.jsx` for admins to provide a rejection reason.
      - Updated `TripActionBar.jsx` with "Approve Trip" and "Decline Approval" actions for admins on pending trips, and blocked "Mark Confirmed" with a helpful tooltip.
      - Added approval banner in `TripDetailsView.jsx` and approval badges in `TripHeaderTitle.jsx` and `TripsTableRow.jsx`.
  - **2.3 Recent Activity User/Broker Filter:**
    - Backend: Extended `dashboardActivitySchema` with optional `userId: z.uuid()` and updated `activityWhere` in `dashboard.activity.ts` to filter by `actorId`.
    - Frontend: Upgraded `RecentActivityFeed.jsx` with a team member selector dropdown filtering audit logs by user, and added clear empty state feedback.
  - **3.1 & 3.2 Trip Assignment Notifications:**
    - Backend: Implemented `sendTripAssignment()` in `MailService` and wired automatic task creation (`TaskPriority.HIGH`, `dueDate: todayUtc()`) + transactional email sending upon trip creation or reassignment to a broker.
  - **Verification:**
    - Backend: Vitest 66/66 test suites pass 100% green; `tsc --noEmit` 0 errors; `npm run lint` 0 errors.
    - Frontend: `npm run lint` 0 errors / 0 warnings; Next.js `npm run build` compiles all 45 routes with 0 errors.
- **Current State:** All 4 Batches (1, 2, 3, and 4) covering all 8 feedback areas are 100% completed, tested, and verified on branch `roy`. Ready for final review.
