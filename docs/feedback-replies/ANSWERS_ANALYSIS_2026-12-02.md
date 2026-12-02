# Ari's answers and new requests: analysis

**Received:** 2 Dec 2026 (meeting cancelled; sent in writing instead).
**Sources:** `reviews/Tribeca_Jets_CRM_Developer_Responses.pdf` (answers to the 19 questions) and `reviews/Tribeca_Jets_CRM_Additional_Developer_Notes.pdf` (three new requests).
**Checked against the code:** 2 Dec 2026.
**Status:** analysis only. Nothing is built, and `FEEDBACK_TRACKER.md` / the plan get updated once you accept the recommendations below.

---

## 1. The short version

| | |
|---|---|
| **Fully answered, can build now** | Q5, Q6, Q7, Q8, Q9, Q10, Q12, Q13, Q14, Q15, Q18 (switch) |
| **Answered, but needs your decision** | Q11 (editable airports breaks a rule), Q4 (a new Accountant role) |
| **Answered, but waits on Anthony (their accountant)** | Q2 (international exceptions), Q3 (which credits reduce the taxable base). Ari explicitly says: confirm with Anthony before implementing FET |
| **Needs something from Ari** | Q16 (no image sent; Ari says any private jet will do), Q17 (Sofia Pro is a paid font, so we need licensed files) |
| **Not approved: Ari wants information first** | Q19 OpenAI. Approval is held for both Ask AI and WhatsApp |
| **New work (not in the plan)** | A1 broker commission structures, A2 commission history, A3 referral agent reimbursements |

**The two answers that change the plan:**
- **Q3 changes how B8's "pay an invoice with credit" works.** Ari does not want credit treated as a payment. Credit comes off the price *before* FET is calculated. The brief's design (a `CLIENT_CREDIT` payment) would compute the wrong FET, so that half of B8 now waits on Anthony.
- **Q4 asks for a login for Anthony that sees FET but no client names.** Today every signed-in staff user can read the client list (the "reads are open" rule), so this needs a **new role** that is shut out of open reads, not just a permission set.

---

## 2. Each answer: what it means for the build

✅ ready to build · ⚠️ needs a decision · ⏳ waits on someone

### FET Accounting (B9)

| Q | Ari's answer | What it means in the system | State |
|---|---|---|---|
| 1 | FET is proportional per payment ($5,000 pre-tax → $375 FET). If a payment already includes FET, carve the tax out of it rather than adding 7.5% again. Each payment is recorded with its own FET | Matches the plan (one FET entry per payment). Work out the share in integer cents, the same way the ledger does | ✅ |
| 2 | Decided **by the itinerary**, not the client. Three choices per trip: **FET included / FET added / not applicable**, with an admin override. Domestic, including within one state, is taxable; international is treated differently. Anthony confirms exceptions | Today a quote has only `fetEnabled` on/off (`quote.prisma:106`). This becomes a three-way mode. **Recommend:** suggest the mode from the route (all-US airports → "added"; any international airport → "not applicable", flagged for review), never decide it silently, and let an admin change it | ⏳ Anthony, for the exceptions. The three-way mode itself can be built |
| 3 | Credit comes off **before** FET: $20,000 − $5,000 credit = $15,000, plus $1,125 FET. It is **not** a payment and has no 14-day reminder. Anthony confirms which credits may reduce the taxable base | **Changes B8.** The planned design records credit as an invoice payment. That would put FET on the full $20,000. Credit becomes a deduction line on the invoice, before tax. Open point: a credit from an earlier *payment* already had FET collected on it, so reducing the base again could double-count. That's exactly what Ari wants Anthony to rule on | ⏳ Anthony |
| 4 | Anthony and authorised admins mark FET as paid to the IRS, with date and amount. **Anthony gets an FET-only login: FET records and trip dates, no client names.** Super admins customise permissions per person | "Mark paid" is a new action in the FET module (catalogue + grant), which is straightforward. **The login is the hard part:** the rule that every signed-in user can read lists (clients, trips…) would hand Anthony client names through the API. Recommend a new **`ACCOUNTANT` role**: refused by `@StaffOnly()` like the referral agent, holding only FET, with FET screens showing trip reference + dates and no client name | ⚠️ needs your OK to add a sixth role. Add a line to AGENTS.md when agreed |

### Invoices, expenses, receipts (B8 / B10)

| Q | Ari's answer | What it means | State |
|---|---|---|---|
| 5 | Yes to invoices without a trip, for catering, ground transport, Wi-Fi and similar extras, with an **optional FET checkbox** | As planned (R2-F4): `Invoice.tripId` optional, scoped by client, plus an FET tick per invoice (off by default) | ✅ **B8's first half can start now** |
| 6 | Yes, expenses reduce profit and commission, **but adjustable per trip**: admins include or exclude each expense, with include-all / exclude-all | `TripExpense` gets a "counts towards profit" flag per row, admin-only to change. Profit in `tallyTrips` subtracts the included ones, so Reports, the Dashboard and percent-of-profit commissions follow automatically | ✅ |
| 7 | **Photo only for now**; no other fields. Permissions follow role settings, to be confirmed | Smallest version of R2-F7: a `RECEIPTS` module (upload photo, list, archive). Proposed defaults: Admin all; Broker and Assistant upload and see their own; Referral Agent locked | ✅ (defaults are ours to propose) |

### Trips, clients, referrals (B11)

| Q | Ari's answer | What it means | State |
|---|---|---|---|
| 8 | A trip transfer **does not** move the client. Moving the client is a separate, permanent reassignment. Commission follows the trip by default, and admins can **adjust or split** it between brokers or others | Client reassignment already exists (`CLIENTS · ASSIGN`). A split is already possible: a trip can carry several commission rows (`CommissionRecipientType.BROKER`). The transfer flow offers to move the broker's commission row to the new broker, and admins split by editing or adding rows. Overlaps with A1 | ✅ |
| 9 | "Referred by" supports **all three**: a referral agent, a broker, or a typed name | R2-C2 plus a broker option. One field with three kinds, like a commission's recipient type | ✅ |
| 10 | No visible way to add a referral → add **"Add Referral"**. Also: what is **Portal Resources**? | Confirms our guess (R2-C2b): the desk page has no add button. **Portal Resources** is the document shelf referral agents see in their portal: brochure, aircraft guide, programme terms (`ReferralResource`). The desk uploads, agents download. Send Ari that explanation | ✅ |
| 11 | Airports come from the trip by default, but **can be changed in the itinerary builder** | **Conflicts with an AGENTS.md rule:** an itinerary reads the route through its trip and never keeps its own copy, so it can't contradict the trip after a rebooking. **Recommend:** changing an airport in the builder **edits the trip's leg** (after a "this changes the trip" confirmation), so there's still one route. A separate itinerary-only airport would bring back the drift the rule exists to prevent | ⚠️ your decision |
| 12 | **Each leg has its own departure and arrival FBO**, with name, full address and contact details | As planned (R2-C4), now confirmed per leg: an FBO list per airport (name, address, phone, email). Each trip leg picks its two FBOs, defaulting from the airport. Today's single `departureFbo` / `arrivalFbo` text on the itinerary and `Airport.assignedFbo` are migrated across. Store it on the leg so operator emails and the schedule see it too, not only the itinerary | ✅ |
| 13 | **Keep both** "Charter Agreement" and a new "Contract" category | Add `CONTRACT` to `DocumentCategory` (one migration, one label) | ✅ |

### Pricing and accounts

| Q | Ari's answer | What it means | State |
|---|---|---|---|
| 14 | Minimum hours are **optional and flexible**: per leg, per day or per trip. Enter, adjust, override or switch off on each estimate. **Default is no minimum** | Today the minimum is stored per aircraft category in Charter Rates and always applied per leg. It becomes a choice on the estimate (None / Per leg / Per day / Per trip, default None), with the hours prefilled from the rate as a suggestion. **Note:** estimates get cheaper the day this ships, because the default stops applying a minimum | ✅ |
| 15 | Team members **set their own password via an invitation link**. Super admins can **send a reset** or **require a reset**. Passwords are never visible, even to a super admin | Reverses the 6 Oct "invitation carries the first password" decision. New: invite link (single use, expiring), an admin "send reset link" action and a "must change password at next sign-in" flag. Passwords are already hashed. Today the only password anyone else ever knows is the invitation's, which this removes. Update the AGENTS.md section | ✅ |

### Look and notifications

| Q | Ari's answer | What it means | State |
|---|---|---|---|
| 16 | Keep the clean top-down look, swap the airliner for **any attractive private jet**. **Email templates should show the Tribeca logo** | No image was sent, and the model doesn't matter. **Recommend:** we pick two or three licensed top-down private jet images and Ari chooses one. **On the logo:** every email has used the Settings logo since B5. If Ari doesn't see it, the logo is probably not uploaded on production (tracker R2-B5a). Check before building anything | ⏳ Ari picks the image; check production for the logo |
| 17 | **Sofia Pro Light** | A commercial font (Mostardesign), not free. We need **licensed files** covering web use (screens) and embedding (PDFs). Most email apps (Gmail, Outlook) ignore custom fonts anyway, so emails fall back regardless. Light is very thin for body text. **Recommend** Light for headings and Regular for body text | ⏳ Ari sends licensed font files |
| 18 | **One company-wide switch**, for an authorised admin. Ari wants to **review the full list of events and recipients** first | Settings switch, read by `notify()`. **We owe Ari the list.** Today: every booking → all Admins and Super Admins; email failed → its sender. Planned: reminders (follow-ups, invoices, operator bills, expiring quotes), FET deadlines, trip transfer requests, reimbursement requests (A3) | ✅ switch; send the list |

### AI

| Q | Ari's answer | What it means | State |
|---|---|---|---|
| 19 | **Not approved yet.** Wants to know: all data or only what's needed, which fields, how it's sent and stored, retention and training, permissions, redaction, and whether it respects each user's CRM permissions | We owe Ari a one-page explanation (section 4). Approval is held for **both** Ask AI and the WhatsApp assistant | ⏳ we send the explanation |

---

## 3. The three new requests

### A1. Commission structure per broker (new)
**Asked:** each broker gets their own rates: one % for broker-generated leads, another for Tribeca-generated leads. A management fee per broker that can be adjusted or waived. A per-booking override. Broker commission and Tribeca net profit calculated automatically. Admin-only, never retroactive.

**Today:** a commission structure exists only for **referral agents** (on their user row, copied onto each commission when it's created). Broker commissions are rows added **by hand** per trip. There's no management fee anywhere, and nothing records who generated a lead.

**What's needed:** structure fields on broker users, a lead-origin marker on the client or trip, a broker commission created automatically at booking from the structure (copied, so later changes never rewrite it), a per-booking override, and "Tribeca net profit" on the trip and in Reports.

**Questions back to Ari before building:**
1. **What is the management fee?** A % Tribeca keeps from the broker's commission, a fixed monthly amount, or a % of the booking?
2. **Percent of what?** Gross profit (price − operator cost), or profit after expenses (Q6)?
3. **Who decides whether a lead is broker-generated or Tribeca-generated,** and when? Can it be set on the client from the lead source?
4. When is the commission created: at booking, or at completion?

### A2. Commission change history (new)
**Asked:** a permanent, searchable history of every change to a broker's commission settings and booking overrides: before → after, the reason, the admin, the time and an **effective date**. Visible on the broker profile and the booking, and never editable.

**Today:** the audit log already records changes permanently and can't be edited. What's missing is a **required reason**, the **effective date**, and a history view on the broker profile and the booking. Small once A1 exists, so build them together.

**Question:** does "effective date" mean a change can be **scheduled for the future** (e.g. new rate from 1 January), or just when it took effect?

### A3. Referral agent expense reimbursement (new module)
**Asked:** in the portal, agents submit an expense (date, category, amount, description, business purpose, receipt PDF/JPG/PNG, client or booking if any). The admin is notified and can approve, decline or ask for more information. Statuses: Pending, More Information Required, Approved, Declined, Paid. Recorded apart from commissions, with payment date and amount. Full history of status changes.

**Fits the system well:** the portal pattern, partner uploads (forced private, read through the record, like referral attachments), `notify()` from B7, and the shared settlement pieces. Approved reimbursements appear in Transactions as their own kind. A new permission module (`REIMBURSEMENTS`: agents create and see their own; admins approve and pay).

**Questions:** is the category list fixed (client meetings, marketing, entertainment, networking, other)? Is there an amount limit, or a monthly cap?

---

## 4. What we owe Ari

1. **The OpenAI explanation (Q19).** Here is what is true today, from the code:
   - **Only what the question needs is sent.** The assistant calls a tool (e.g. "trips this week"), and each tool returns a fixed short list of fields, never whole records.
   - **Passport numbers and dates of birth are never sent.** A test checks that they can't be. Document files (PDFs) are never sent either.
   - **It acts as the person asking**, with their own permissions and reach. A broker's assistant sees only that broker's records.
   - **OpenAI doesn't keep the conversation in our account** (`store: false`). Under OpenAI's business terms, API data is **not used for training**. OpenAI may hold requests for up to 30 days for abuse monitoring, and zero retention can be requested from OpenAI. Check the current wording on OpenAI's site before sending.
   - **Memory is short:** six exchanges at most, gone after 30 minutes. Every question and action is in the audit log, without the message text.
   - **Redaction is possible:** we can drop whole fields (e.g. client phone and email) from every tool, at the cost of the assistant not being able to answer about them.
2. **The notification list (Q18):** every event and who receives it, now and planned.
3. **What Portal Resources is (Q10):** one paragraph.
4. **Two or three jet images (Q16)** to choose from.
5. **Follow-up questions:** A1 (four), A2 (one), A3 (two). Also ask for **Anthony's email address**, so the FET questions (Q2 exceptions, Q3 credits, the actual IRS deposit deadline) can go straight to him.

---

## 5. Recommended order

**Can start now (nothing missing):**
1. **B8a: invoices without a trip, with the FET tick** (Q5).
2. **B10: expenses (per-trip include/exclude) and receipt photos** (Q6, Q7).
3. **B11, the answered parts:** invite link and admin reset (Q15), Contract category (Q13), Add Referral and "Referred by" (Q9, Q10), FBOs per leg (Q12), flexible minimum hours (Q14), trip transfer (Q8).
4. **The notification switch (Q18)**, together with the reminders work already planned, once Ari has seen the event list.

**After your decisions:** Q11 (editable airports), Q4 (Accountant role).

**After Anthony:** B8b (credit on an invoice) and B9 (FET). The answers cover most of B9, but Ari asked for Anthony's confirmation first.

**After Ari's follow-ups:** A1 + A2 (commissions), A3 (reimbursements), the font (Q17), Ask AI and the WhatsApp go-live (Q19).

**"B8 before B9"** (the OK still pending from you) mostly settles itself: B8a goes first because it's ready, and B8b and B9 both wait on Anthony.
