# Codex prompt — Feedback B12b: FET reports and Send to Accountant

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

**Prerequisite: B12a is built** (`FetEntry`, `FetAdjustment`, the `FET`
module with `EXPORT` and `SEND`, the Accountant role). Read
`docs/codex-prompts/feedback-b12a-fet-core.md` and its report first.

---

## What this batch is

Ari's FET items 8–13 (`reviews/19.11.2026.md`): generate a report, send it
to the accountant, keep the history, admin resends, accountant settings,
and never send automatically.

| # | Item | Ari |
|---|---|---|
| 1 | **Generate FET report** for chosen entries, a month, a quarter, a date range, or everything outstanding; PDF, Excel, CSV | 8 |
| 2 | **Send to Accountant** through the one compose form; entries become *reported* **only when the mail server accepts it** | 9 |
| 3 | **Report history**: number, date, period, total, entry count, user, recipient, delivery status, PDF; resend | 10, 11 |
| 4 | **Accountant settings**: name, email, CC, default subject and body, default reporting period | 12 |
| 5 | **Never auto-send**; the generator is callable by a future job | 13 |

**One decision to carry, from Ari's later answer:** the 19 Nov list puts
client names in the report, but on 2 Dec (Q4) Ari said the accountant must
see "FET records and trip dates, but no client names". **The later answer
wins: reports carry no client names** — booking (trip) numbers and invoice
numbers identify each line. It is stated to Ari in `reply-to-ari.txt`.

Do **not** read AGENTS.md in full — it is long and every batch paid for it. Read only the sections named here (search by heading), plus any section a file you change points you to. Most in play: "An email's record says what
actually happened to it" (one compose form, `POST /emails`, the queue,
`SENT` means a mail server accepted it, `markSent`, `MailOutcomes`, "Core
mail never imports a business module"), "Emails and PDFs share one design
system", "Every file export goes through `common/export/tabular.ts`",
"Never store a figure…" (the snapshot exception), "A setting is read by
the module it governs", "Never add a setting nothing reads", and the
document-number helper (`common/database/document-number.ts`).

## What exists today (read it before changing it)

- B12a's `FetEntry` (with `reportedAt` / `reportedById`, set manually for
  now) and `FetAdjustment` (with `reportedAt`).
- `MailOutcomes` (`core/mail/mail.outcomes.ts`): handlers have only
  `onFailed(emailMessageId)`; the worker calls `failed()` after marking a
  row FAILED.
- `POST /emails` (`email-templates/emails.service.ts`) resolves context
  records, renders the attachment (`renderPdf` per kind), checks the
  right to mark, stores `email_messages`, queues. `email.fields.ts` is the
  merge-field catalogue. `ComposeEmailDialog.jsx` is the only form.
- PDFs: `common/pdf/` blocks, `finalizePdf` running header/footer; exports:
  `common/export/tabular.ts`.

## Migration (one, hand-written, read before it ships)

1. `fet_reports` (`FetReport`): `number varchar(20) UNIQUE` (from
   `document-number.ts`, "FET-2026-0007"), `periodKind` enum `ENTRIES |
   MONTH | QUARTER | RANGE | OUTSTANDING`, `periodFrom date NULL`,
   `periodTo date NULL`, `entryCount int`, `taxableTotal numeric(12,2)`,
   `fetTotal numeric(12,2)`, `lines jsonb` (the frozen lines), `sentAt
   timestamptz NULL`, `sentById NULL`, four audit columns, six archive
   columns. **A snapshot** (see Docs).
2. `fet_report_items` (`FetReportItem`): `reportId`, `entryId NULL`,
   `adjustmentId NULL` (exactly one set — CHECK), unique per report per
   item. No audit columns beyond `createdAt`/`createdById` — written once
   with its report; add it to AGENTS' exempt list with that reason (a
   sixth exception needs a line there — AGENTS).
3. `email_messages.fetReportId uuid NULL` (FK, SetNull), index.
4. `company_settings`: `accountantName varchar(120) NULL`,
   `accountantEmail varchar(254) NULL`, `accountantCc text[] NOT NULL
   DEFAULT '{}'`, `fetReportSubject varchar(200) NULL`, `fetReportBody
   text NULL`, `fetReportPeriod` enum `MONTH | QUARTER` default `MONTH`.
5. `EmailTemplate` / merge: the starter **`FET_REPORT`** template ships in
   this migration (AGENTS: "A starter template a flow opens with ships in
   a migration, not only in the seed").

## 1. Generate (item 8)

`POST /fet/reports` (`FET · EXPORT`) with one of: `{ entryIds }`,
`{ month: "2026-11" }`, `{ quarter: "2026-Q4" }`, `{ from, to }`,
`{ outstanding: true }`.

- **What goes in:** live, non-exempt entries **not yet reported**, whose
  **payment date** falls in the period (or the chosen ids — reported ones
  among them are refused with a 400 naming them; a resend is item 3), plus
  every **unreported adjustment** on entries in the period. Empty → 400
  "Nothing to report for <period>".
- Writes a `FetReport` with its **frozen lines** (per line: trip number,
  invoice number, leg dates and airports, payment date, payment amount,
  taxable, FET, rate; per adjustment: kind, effective date, deltas,
  reason) and the totals, computed by B12a's pure functions — **no client
  names**. Never recomputed afterwards: this is what was told to the
  accountant.
- Generating does **not** mark anything reported.
- Files: `GET /fet/reports/:id/file?format=pdf|xlsx|csv` (`FET · EXPORT`).
  PDF in the shared design (company name and logo from Settings, report
  number, period, generated date, lines table, adjustments table, grand
  totals, `Page x of y`), times on a 24-hour clock. XLSX/CSV through
  `tabular.ts` (money as numbers).
- Dashboard (B12a's page, rebuilt in review on the shared pattern: the
  toolbar is `components/table/fet/FetToolbar.jsx`, the ledger
  `FetEntriesContainer.jsx`, display helpers `lib/fet.js`, and "Mark paid to
  IRS" is `components/fet/PayIrsDialog.jsx` — follow that shape). A
  **Generate report** button in the toolbar (for `FET · EXPORT`, beside
  "Mark Paid to IRS") opens a dialog — Selected
  entries (from the table's checkboxes) / Month / Quarter / Date range /
  All outstanding, with the default period from
  `settings.fetReportPeriod` (the last full month or quarter) — then shows
  the report with Download PDF / Excel / CSV and **Send to accountant**.

## 2. Send to Accountant (item 9)

Through the **one** compose form and `POST /emails` — never a second
email path.

- `POST /emails` accepts `fetReportId` as context. The right to send it is
  **`FET · SEND`** (checked before anything is resolved — 403). The PDF is
  attached by `FetService.renderReportPdf`. Merge fields (new source
  `fet_report` in `email.fields.ts`): `report_number`, `report_period`,
  `report_fet_total`, `report_entry_count`, `accountant_name`.
- The compose dialog opens prefilled: To = `accountantEmail`, CC =
  `accountantCc`, subject/body = `fetReportSubject`/`fetReportBody` (else
  the `FET_REPORT` template). With no accountant email on file it says so
  and links to Settings › Accountant; it does not invent one. The admin
  previews (the dialog's preview) and clicks Send — **that click is the
  approval** (Ari: "admin previews and approves, then send").
- **Marked reported only on `SENT`** (Ari: "Mark entries as Sent only
  after the email goes through successfully"). This is stricter than B6's
  `markSent`, on purpose:
  - extend `MailOutcomeHandler` with an **optional** `onSent(id)` and call
    `MailOutcomes.sent(id)` from the worker right after it writes `SENT`
    (additive — existing handlers unchanged; core mail still imports no
    business module);
  - `FetService` registers a handler: for an email with `fetReportId`, in
    one transaction set the report's `sentAt`/`sentById` (first send
    only) and every item's entry/adjustment `reportedAt` = the send time,
    `reportedById` = the sender — **only where still null** (an entry sent
    in another report keeps its first date); audit `fet.report_sent` with
    the recipient and total;
  - `LOGGED` (no mail server) → nothing is marked; the screen says the
    report was not delivered;
  - `FAILED` → nothing is marked, entries stay outstanding, and the
    sender is notified (the existing `EMAIL_FAILED` notification).
  - The B10 FET reminders stop for those entries once reported.

## 3. History and resend (items 10, 11)

- `GET /fet/reports` (paginated, newest first, `archived` tab) and
  `GET /fet/reports/:id`: number, created, period, totals, entry count,
  created by, **sends** (from `email_messages` with that `fetReportId`:
  recipient, time, status QUEUED/SENT/LOGGED/FAILED, sender), PDF link.
- **Resend** = compose again with the same report (same frozen PDF); a
  second SENT adds a send to the history and changes no entry.
- Archive / restore a report (`FET · EXPORT`) — only one never sent;
  a sent report is a record and stays (400).
- A **Reports** tab in `FetToolbar`'s `FET_TABS` (beside FET Entries /
  Archived / IRS Payments), with the table and a card view below `lg`, as
  `IrsPayments.jsx` does.

## 4. Accountant settings (item 12)

Settings › **Accountant** (Settings · Edit, as every section): name,
email (validated), CC list, default subject, default body (merge fields
listed beside it), default reporting period (Month / Quarter). Fields in
`settings.dto.ts`, `settings.view.ts`, `SETTINGS_FIELDS`. Each has a
reader (compose prefill; generate dialog default) — add the rows to
`docs/MODULES.md` §26.

## 5. Never auto-send (item 13)

No scheduler sends anything. Put the report creation in one service
method (`FetService.generate(actor, selection)`) that a future job could
call; add a one-line comment that auto-sending is deliberately absent
(Ari, 19 Nov item 13). Nothing else.

## Tests (vitest)

- Selection: each kind picks the right unreported, non-exempt entries and
  adjustments by payment date; reported ids refused; empty → 400.
- Snapshot: lines and totals frozen — changing an entry after generating
  leaves the report unchanged; no client name anywhere in lines, PDF text
  or CSV.
- Send: 403 without `FET · SEND`; `SENT` → entries/adjustments reported
  once (a second report's SENT does not overwrite an earlier date);
  `LOGGED` and `FAILED` → nothing reported; `MailOutcomes.sent` with no
  handler or a throwing handler never breaks the worker.
- Archive refused for a sent report.
- Settings fields round-trip; compose prefill without an accountant email.

## Postman — not yours (Claude, in the final Postman pass)

Do not touch `Backend/postman/`. Kept so the final pass knows what to cover:
FET Accounting folder (B12a's builder): generate (each selection kind),
files (check the PDF/CSV bytes are not a JSON body — AGENTS: a streamed
file must be compared, not its headers), the 400s, history, send through
`POST /emails` with `fetReportId` on the log-driver API (expect LOGGED and
nothing reported), archive. Settings: the Accountant section. Do not run
builders or Newman.

## Docs — not yours (Claude, in review)

Do **not** edit any `.md` file (AGENTS.md, docs/, HANDOFF, the tracker, the checklist, reply-to-ari). Kept so the review knows what to write:
- `AGENTS.md`: `FetReport` is a snapshot (lines and totals frozen; only
  sends are added); `FetReportItem` joins the exempt list with its reason;
  "FET entries are reported only when the mail server accepts the report
  (`MailOutcomes.sent`) — stricter than `markSent`, by Ari's rule"; "FET
  reports carry no client names (Q4)"; "Nothing sends to the accountant
  automatically (Ari item 13)".
- `docs/MODULES.md` §26 (the Accountant rows) and
  `docs/MODULE_FEATURE_STATUS.md` (FET Accounting, Email Templates,
  Settings).

## Checks

While working, run only the tests for the files you touch (`npx vitest run <path>`), never the full suite. Once, at the end, run:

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

Write `docs/codex-reports/feedback-b12b-fet-reports.txt` **as you go** — one line per finished item, so a stop part-way leaves a record. Keep it under 80 lines; give a three-line summary in chat.

1. Per item: done / partly / not done, and any mismatch with the code or this brief.
2. Decisions you made that this brief did not settle.
3. Where `MailOutcomes.sent` is called in the worker.
4. Check results as counts (tests, pages built). **No** command output, file list, migration SQL or `git status` — Claude reads the diff.
5. One line: nothing committed, migration not applied, no database or `.env` touched.
