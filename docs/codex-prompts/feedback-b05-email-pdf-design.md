# Codex prompt — Feedback B5: email and document design system

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

Three items: **one design for every email and every PDF**, using the
company's own branding from Settings. **No migration.** Nothing about what
an email or document *says* changes. Only how it is built and how it looks
changes, plus the branding gaps listed in item 2. The tracker and plan are
`docs/FEEDBACK_TRACKER.md` (Round 3, R3-01–R3-03, decision D14) and
`docs/FEEDBACK_IMPLEMENTATION_PLAN.md` (B5).

| ID | Item |
|---|---|
| R3-01 | One email design system in `core/mail/mail.layout.ts`; every email composes from its blocks |
| R3-02 | Branding from Settings everywhere: logo-on-dark in the email header, contact block in the footer (all or nothing), any uploaded logo format works in PDFs and emails, no hardcoded company name in emails or documents |
| R3-03 | One PDF design in `common/pdf/`; quote, itinerary, invoice, operations report and the branding preview move onto it; the on-screen quote and itinerary previews match |

**D14 (decided):** no Figma. Design from the app's own look: dark ink, a
purple accent, Montserrat where the reader allows it, and a close system
fallback elsewhere. Ari's font (Q14) and jet image (Q13) are **not**
answered. Put the font in one place so it is a one-line swap later, and
leave the jet image out.

Read AGENTS.md in full first. The rules most in play:
- "An email's record says what actually happened to it": every email is
  built in one shell (`renderEmail` / `renderMessage`), always with a
  plain-text part, and every value from a person is escaped there.
- "The company's name and logo are never hardcoded", and the letterhead's
  contact block is **all or nothing** (`showContactBlock`).
- "Every time is shown on a 24-hour clock". No AM/PM in any email or PDF.
- "Never display a number the data did not supply". An absent value is an
  em dash, never a stand-in.
- D15, "Passenger weights and luggage are operator data". The client quote
  and itinerary PDFs must still carry neither. The B4 tests pin this, and
  they must stay green.
- "Fix a module when we reach it", plus backwards compatibility for shared
  changes: `EmailContent` and the PDF render functions keep their current
  call signatures working. Add to them; do not rename or remove.

## Design tokens: one source

Today the email shell uses gold (`#b8996a`), the PDFs use a zinc palette
(`PDF_THEME`), and the app uses `globals.css`. Three palettes for one brand.

- Create `Backend/src/common/brand/design-tokens.ts` with the colours,
  font stacks and type scale both emails and PDFs use. Take the colours from
  the app's tokens in `Frontend/src/app/globals.css`: ink `#252832`
  (`--primary`, `--sidebar`), page `#f3f4f8` (`--page-bg`), accent purple
  `#b44ff3` (`--purple`), muted `#808080`, border `#ddddde`, white. Add a
  darker purple for text on white if `#b44ff3` fails WCAG AA at body size,
  and say which you chose.
- `mail.layout.ts` and `common/pdf/` both import from it. `PDF_THEME`
  stays exported (callers use it) but reads its values from the tokens.
- **Font:** one constant names the brand font. Emails use
  `Montserrat, 'Helvetica Neue', Helvetica, Arial, sans-serif` with a Google
  Fonts `<link>` in the head. Apple Mail and iOS honour it, and Gmail and
  Outlook fall back. PDFs embed Montserrat (Regular, SemiBold, Bold) from
  TTF files committed under `Backend/assets/fonts/` with the OFL licence
  file beside them. Register them once in `createPdfDocument`. If a file is
  missing, fall back to Helvetica rather than crash. Check that the
  Dockerfile copies `assets/` into the image.

## 1. R3-01 — Emails

Rebuild `core/mail/mail.layout.ts` as the email design system:

- **Shell:** nested tables, inline styles, 600px max width, fluid below.
  It must read at 320px. Include an Outlook `<!--[if mso]>` fixed-width
  wrapper so Word's renderer does not stretch it. Keep `color-scheme: light
  only`, the hidden preheader, and the plain-text part.
- **Blocks**, each a function and composable: header, eyebrow, heading,
  paragraph, button (bulletproof: a table cell with padding, not a padded
  `<a>` alone), **details table** (new: label/value rows, money
  right-aligned, for trip and money facts), code, credentials, notice,
  divider, footer.
- **`EmailContent` gains `details?: { label: string; value: string }[]`.**
  Everything else stays as it is, so callers that do not pass it are
  unchanged.
- **Header (R3-02):** the logo-on-dark when one is uploaded, then the main
  logo, then the text wordmark (the company name, never a literal). Give
  the `<img>` explicit `width` and `height` attributes (Outlook ignores CSS
  sizes), and alt text set to the company name.
- **Footer (R3-02):** the system/personal line, as today, plus the
  **contact block when `showContactBlock` is on and none of it when it is
  off**. The contact block is website, email, phone and address, the same
  fields and the same rule as `documentBranding()`. Extend
  `MailService.brand()` to carry the contact block and the logo-on-dark
  URL. `EmailBrand` gains optional fields only.
- **Every email goes through the blocks:** the seven account emails in
  `MailService` (two-factor code, invitation, password reset code, password
  changed, trip assignment, trip approval request, approval decision) and
  the composed message (`renderMessage`). Where an email states trip or
  money facts in sentences today (the trip emails), move those facts into
  a details table and keep the sentence that says why the email was sent.
  Never add a fact the email does not already carry.
- **Plain text:** every email still has a text part with the same facts,
  including the details rows as `Label: value` lines.

## 2. R3-02 — Branding everywhere

- **Any uploaded logo works.** `SettingsService.readUploadRaster` returns
  null for anything but PNG and JPEG today. That means a WebP, GIF or AVIF
  logo prints as nothing, and so does a quote or itinerary *photo* in those
  formats. Add `sharp` (pin an exact version, at least two weeks old, and
  check it installs on the Dockerfile's `node:22-bookworm-slim` base) and
  convert WebP, GIF (first frame) and AVIF to PNG in `readUploadRaster`.
  PNG and JPEG pass through untouched. A file that fails to convert is
  still null, never an exception. Put the conversion in `common/files/` as
  a pure function with tests, so this does not become a second copy.
- **Email logos are PNG.** Outlook does not show WebP or AVIF. Add an
  optional `?format=png` to the public `GET /settings/branding/logo` and
  `/settings/branding/logo-on-dark` routes, converting through the same
  function. Use it for the email header's logo URL. Without the parameter,
  the routes behave exactly as today, because the app uses them.
- **PDF metadata:** `createPdfDocument`'s `Creator` and `Producer` are the
  literal "Tribeca Jets Command Center". Make them the company name from
  Settings (`<Company> Command Center`), and set `Author` to the company
  name. Every caller already has the brand to hand.
- **Hardcoded names in emails and documents:** fix these:
  - `pdf.document.ts` Creator/Producer (above).
  - `settings.service.ts`: the filename `tribeca-document-header-preview.pdf`
    becomes a slug of the company name.
  - `whatsapp-phone.service.ts`: "Your Tribeca Jets code is …" uses the
    company name.
  - Any other filename, PDF title or email string you find naming Tribeca.
  - Frontend: the quote preview (in `AddQuoteDialog.jsx`) and
    `ItineraryPreview.jsx` must render the name and logo only through
    `TribecaLetterhead` / `useBranding()`. Fix any literal you find there.

  **Report, don't change** the rest: API error strings ("updated by the
  Tribeca desk"), the Swagger title, the `MAIL_FROM` env default and the
  WhatsApp agent's instructions. List each with its file and line in the
  report. They are not emails or documents, and some are configuration.

## 3. R3-03 — One PDF design

Build the design system in `common/pdf/` (extend `pdf.document.ts`; split
it into files if it grows past about 600 lines):

- **Page:** Letter, the current margins, one grid with a consistent left
  edge and column widths.
- **Type scale:** document title, section heading, body, small and caption
  sizes, all constants in the tokens file.
- **Header on the first page:** logo (when `logoOnDocuments`) or the
  wordmark; document title ("QUOTE", "ITINERARY", "INVOICE", report name),
  number and date. Later pages get a slim running header (title and
  number).
- **Footer on every page:** the contact block, all or nothing as today, and
  "Page x of y". `bufferPages` is already on; draw the footers in
  `finalizePdf`.
- **Blocks:** section heading, key/value grid, **table** (header row,
  right-aligned money and numbers, light row rules, header repeated after a
  page break, no row split across pages), **totals block** (subtotal lines,
  a strong total), notes and terms block, the route banner and the broker
  advisor block (both restyled to the system).
- **Move every renderer onto it:** `renderQuotePdf`, `renderItineraryPdf`,
  `renderInvoicePdf`, `renderOperationsReportPdf` and
  `renderBrandingPreviewPdf`. Their **signatures do not change**, and their
  content does not change: same facts, same order of sections, same D15
  exclusions, 24-hour times, em dashes for blanks. The B4 two-photo row on
  the quote (exterior and interior side by side) stays.
- **On-screen previews match the PDFs:** the quote form's preview tab and
  `ItineraryPreview.jsx` use the same section order, headings and table
  layout, styled from `globals.css` tokens (add tokens there if you need
  them; never a raw hex in a component). They need not be pixel-identical,
  but someone comparing the screen with the downloaded PDF should see the
  same document. Keep them responsive (375 / 768 / 1440).

## Samples: the review needs to see every email and PDF

Add `Backend/scripts/render-design-samples.ts`, run with
`npx tsx scripts/render-design-samples.ts <outDir>`. It renders, from fixed
sample data and **without a database or mail server**:
- each of the eight emails as `.html` and `.txt`, with branding variants:
  no logo (wordmark), with logo, contact block on, contact block off;
- each of the five PDFs, plus a quote and an itinerary long enough to run
  to a second page, plus a variant with a WebP logo to prove the
  conversion.

The sample data uses `example.com`, invented names and a company called
"Sample Charter Co.". **The samples must not say Tribeca anywhere.** That
is the test that nothing is hardcoded. Do not commit the output. Run it,
inspect the files, and say in the report what you checked, including the
HTML at 320px and 600px in a browser.

## Tests (vitest)

- Escaping still holds in every block, including `details` labels and values.
- Header logo order: on-dark, then logo, then wordmark. The wordmark is the
  company name.
- Contact block all or nothing in the email footer, matching the PDF rule.
- Every `MailService` email produces HTML through `renderEmail` and a
  non-empty text part, and the details rows appear in the text part.
- The image conversion function: WebP, GIF and AVIF become PNG (generate
  tiny fixtures with `sharp` in the test); PNG and JPEG pass through
  byte-identical; garbage becomes null.
- `?format=png` on the branding routes returns `image/png`; without it the
  stored type is returned, as today.
- PDF metadata carries the company name; every page has "Page x of y"
  (read the buffered pages or the text stream, whichever is reliable).
- The existing PDF, portal (D15) and mail tests stay green. Where one
  asserted on old layout details (a colour, a literal), update the
  assertion and say which in the report.

## Postman (written now, captured later)

- Settings folder: a `GET /settings/branding/logo?format=png` request with
  its 200 and 404 (no logo) examples. **Update the builder only. Do not
  run builders or Newman.** Claude has that run done after review.

## Docs (same pass)

- `docs/MODULE_FEATURE_STATUS.md` for every module whose emails or PDFs
  changed (Auth/Users mail, Quotes, Itineraries, Receivables, Reports,
  Settings, Email Templates, Client Portal).
- `AGENTS.md`: add the durable rules, and say which you added. At least:
  emails and PDFs are built only from the shared blocks and the one tokens
  file; any uploaded image reaches a PDF through the shared conversion; the
  brand font is one constant.
- Do **not** edit `HANDOFF.md`, `docs/FEEDBACK_TRACKER.md`,
  `docs/DEVELOPER_TEST_CHECKLIST.md` or `docs/feedback-replies/`.

Then run and paste:

```
cd Backend
npx prisma generate
npm run lint
npx tsc --noEmit
npm test
npx tsx scripts/render-design-samples.ts <a temp folder>
cd ../Frontend
npm run lint
npm run build
```

Also check the quote and itinerary previews at about 375px, 768px and
1440px with no horizontal scroll, and grep every changed file for AM/PM
and `hour12`.

## Report

Write it to `docs/codex-reports/feedback-b05-email-pdf-design.txt`, with a
short summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. Decisions left to you: the darker purple (if any), the sharp version,
   the type scale, and anything the brief did not cover.
4. The hardcoded-name list (fixed, and reported but not changed).
5. Run output (counts) and what you checked in the samples.
6. Confirmation: nothing committed, no migration, no database or `.env`
   touched, builders and Newman not run (`git status`).
