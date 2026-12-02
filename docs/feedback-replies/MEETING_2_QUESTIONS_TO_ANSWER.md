# Questions we need answered

**Meeting, 2 December 2026** · Sent on 25 November; none are answered yet.

Each question shows **where** it applies, **why** we need the answer, and **what we recommend**. A plain "yes, go with your recommendation" is a perfectly good answer.

**If there's only time for two, ask Q5 and Q3.** Those two let the next piece of work (invoices and credit) start straight away.

---

## FET Accounting

A new admin-only section that tracks the 7.5% federal tax collected on each payment and sends it to your accountant.

### Q1. When a client pays part of an invoice, how much of that payment is FET?
- **Where:** Finance → Invoices → Record payment; the new FET section
- **Why:** each payment creates an FET entry with a 14-day deadline. We need to know how much tax that entry holds.
- **We recommend: a proportional share.** If the client pays half the invoice, half the FET is collected. The FET owed then always matches the money actually received, and part-payments never overstate or understate the tax.

### Q2. When the price already includes FET, is that decided per trip, or always for certain clients?
- **Where:** Quotes → New Quote (pricing)
- **Why:** a price with FET included is calculated backwards (the tax is carved out of the total). We need to know where to put the switch.
- **We recommend: per quote, on the quote form.** It's the simplest option and covers every case. If some clients always get FET-included pricing, we can add a default on the client later.

### Q3. If a client's credit is used to pay an invoice, does that count as a payment for FET, with its own 14-day reminder?
- **Where:** Clients → a client → Credit; Finance → Invoices (paying with credit)
- **Why:** paying an invoice with credit is new. We need to know whether it creates an FET entry.
- **We recommend: yes, it counts as a payment.** It pays for a flight, so the tax is due on it like any other payment. **One check for your accountant:** if the credit came from a cancelled trip whose FET was already paid to the IRS, it should not be taxed twice.

### Q4. Who marks FET as "paid to the IRS", and should it record the date and amount?
- **Where:** the new FET section
- **Why:** this decides who sees the "Mark paid to IRS" button and what it asks for.
- **We recommend: admins only**, recording the **date, amount and a reference** (the confirmation number). That leaves a full record if the IRS ever asks. You can give the button to, or take it from, any person in their permissions.

## Invoices, expenses and receipts

### Q5. What would you use an invoice without a trip for (a cancellation fee, a membership…)? Can it include FET?
- **Where:** Finance → Invoices → New Invoice
- **Why:** today every invoice must belong to a trip. Allowing invoices without one changes reports, the client portal and FET.
- **We recommend: allow it for fees that aren't a flight** (cancellation fees, memberships, extras). FET would be **off by default**, with a switch you can turn on per invoice. Your accountant should confirm which fees carry FET.

### Q6. Should trip expenses (catering, transport) reduce the trip's profit, and so the broker's commission?
- **Where:** Trips → a trip (a new Expenses section); Reports
- **Why:** this changes the profit figure on every report, and it can change what people are paid.
- **We recommend: yes, reduce the profit.** It's the true profit, and reports would otherwise overstate it. Apply it **only to trips booked after the change**, so nobody's past commission moves.

### Q7. For receipts, what should we record besides the photo, and who may upload and see them?
- **Where:** a new Finance → Receipts section
- **Why:** this decides the fields on the upload form and who can open it.
- **We recommend:** record the **amount, date, vendor, category and (optionally) the trip** it belongs to. **Any staff member can upload**; only **admins and the person who uploaded** can see a receipt.

## Trips, clients and referrals

### Q8. When a trip moves to another broker, should the client move too, and does the commission follow the trip?
- **Where:** Trips → a trip → Transfer (new)
- **Why:** this decides who owns the client afterwards and who is credited with the trip.
- **We recommend:** **the trip and its credit go to the new broker. The client stays with their broker**, unless the admin ticks "move the client too". One trip shouldn't silently take a whole client relationship with it.

### Q9. "Referred by": a referral agent picked from a list, a name typed in, or either?
- **Where:** Clients / Leads → Referred by; the Referrals page
- **Why:** only an agent picked from the list can be tracked and paid a commission.
- **We recommend: either.** Pick an agent from the list when they're one of yours, so the commission is tracked. Type a name when it was a friend or another client, with no commission.

### Q10. When you said Referrals isn't working, what did you see: an empty page, an error, or no way to add one?
- **Where:** sidebar → Referrals
- **Why:** we can't reproduce an error. We think the page is empty because the desk has no way to add a referral.
- **We recommend:** we add a **"Log referral"** button for the desk. Please confirm that's what was missing. If you saw an error, a screenshot would help.

### Q11. Airports not showing in the itinerary builder: which trip was it, and did you expect to choose the airports there?
- **Where:** Itineraries → New Itinerary
- **Why:** by design, an itinerary takes its airports from the trip you pick, so the two can never disagree. We need the trip to find what went wrong.
- **We recommend: keep taking the airports from the trip.** If the trip changes, the itinerary follows automatically. Please tell us the trip and we'll fix whatever hid them.

### Q12. On a multi-leg trip, should the itinerary have one departure/arrival FBO, or one per leg?
- **Where:** Itineraries → FBO fields; Airports (a list of FBOs per airport)
- **Why:** today there's one FBO field for the whole itinerary.
- **We recommend: one per leg.** Each stop has its own FBO, and the crew and passengers need the right one for each leg.

### Q13. Contracts: rename the "Charter Agreement" category to "Contract", or keep both?
- **Where:** Document Vault → Category
- **Why:** two categories that mean the same thing get filed inconsistently.
- **We recommend: rename it to "Contract".** Existing documents move over automatically and nothing is lost.

## Pricing and accounts

### Q14. Instant Estimate: should the minimum billable hours apply to each leg, or once per trip?
- **Where:** Instant Estimate
- **Why:** today a round trip is charged the minimum twice. A 1-hour hop each way with a 2-hour minimum is billed as 4 hours, not 2.
- **We recommend: once per flying day.** A same-day round trip is charged the minimum once, and a return on another day is charged again. That's how most operators charge.

### Q15. Inviting a team member: keep setting their first password yourself, or send a link so they set their own?
- **Where:** Users & Roles → Invite
- **Why:** today the person inviting knows the new member's password, and it sits in an email.
- **We recommend: send a link.** Nobody else ever knows a person's password. This matters because the system holds passports and IDs.

## Look and notifications

### Q16. Can you send the private-jet image? Should it replace the plane picture everywhere, or only on Email Templates?
- **Where:** cards that show the plane background (Email Templates and others)
- **Why:** we need the image itself, and to know where it goes.
- **We recommend: replace it everywhere**, so the look is consistent. Please send a high-resolution image you have the rights to use.

### Q17. Which font is Tribeca's font?
- **Where:** every email and PDF
- **Why:** we're using Montserrat until we know. We need the font's name or files.
- **We recommend:** send the **font name, and the font files if it isn't a free Google font**. Some fonts need a licence to use in emails and PDFs.

### Q18. Notification emails: should each person choose whether they get them, or one switch for the whole company?
- **Where:** 🔔 notifications; My Account or Settings
- **Why:** this decides where the on/off switch lives.
- **We recommend: each person chooses** in My Account. The bell inside the system always stays on. Important emails (like "your email failed to send") are always sent.

## AI

### Q19. Is it OK for "Ask AI" to use OpenAI, which means client data is sent to OpenAI to answer questions?
- **Where:** Ask AI button in the top bar (and the WhatsApp assistant)
- **Why:** today Ask AI only matches keywords, which is why its answers are poor. Proper answers need OpenAI.
- **We recommend: yes.** We use OpenAI's business service with storage switched off, so it doesn't keep the conversations. Each person's AI sees only what that person is already allowed to see.

---

## Notes during the meeting

| Q | Answer |
|---|---|
| 1 | |
| 2 | |
| 3 | |
| 4 | |
| 5 | |
| 6 | |
| 7 | |
| 8 | |
| 9 | |
| 10 | |
| 11 | |
| 12 | |
| 13 | |
| 14 | |
| 15 | |
| 16 | |
| 17 | |
| 18 | |
| 19 | |
