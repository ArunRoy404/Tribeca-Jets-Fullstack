# Questions for Ari

Sent: 25 Nov 2026 (by the developer)

The numbers here are the order in the message to Ari. Tracker IDs in
`docs/FEEDBACK_TRACKER.md`: 1–4 → R2 Q1, Q2, Q3, Q5 · 5 → R2 Q17 ·
6–13 → R2 Q6, Q7, Q8, Q9, Q10, Q11, Q12, Q16 · 14–15 → R1 Q1, Q2 ·
16–18 → R2 Q13, Q14, Q15 · 19 → OpenAI OK (pending since 20 Nov).

---

Hi Ari, before we build the next set of changes, we need your answers on a few points:

## FET Accounting

1. When a client pays part of an invoice, how much of that payment is FET — a proportional share (half the money = half the FET), or the FET first?
2. When the price already includes FET, is that decided per trip, or always for certain clients?
3. If a client's credit is used towards an invoice, should that count as a payment for FET, with its own 14-day reminder?
4. Who marks FET as "paid to the IRS", and should it record the date and amount paid?

## Invoices, expenses and receipts

5. An invoice without a trip: what would you use it for (a cancellation fee, a membership…)? Can it include FET?
6. Should trip expenses (catering, transport) reduce the trip's profit, and so the broker's commission?
7. For receipts: what should we record besides the photo (amount, date, vendor, the trip it belongs to?), and who may upload and see them?

## Trips, clients and referrals

8. When a trip is transferred to another broker, should the client move to them too, and does the commission follow the trip?
9. "Referred by": should it be one of your referral agents picked from a list, a name typed in, or either?
10. When you said Referrals isn't working, what did you see: an empty page, an error, or no way to add one?
11. Airports not showing in the itinerary builder: which trip was it, and were you expecting to choose the airports there? (Today they come from the trip you pick.)
12. On a multi-leg trip, should the itinerary have one departure/arrival FBO, or one per leg?
13. Contracts: rename the existing "Charter Agreement" category to "Contract", or keep both?

## Pricing and accounts

14. Instant Estimate: minimum billable hours are applied to each leg, so a round trip is charged the minimum twice (a 1-hour hop each way with a 2-hour minimum is billed as 4 hours, not 2). Is that how you price, or should the minimum apply once per trip?
15. When you invite a team member, you set their first password and the email includes it. Keep that, or send a link so each person sets their own and nobody else knows it?

## Look and notifications

16. Could you send the private-jet image you'd like? Should it replace the background on every screen that uses the plane picture, or only Email Templates?
17. Which font is Tribeca's font?
18. Notification emails being optional: should each person choose, or one switch for the whole company?

## AI

19. To make "Ask AI" in the CRM give proper answers, it will use the same OpenAI service as the WhatsApp assistant, which means client data is sent to OpenAI to answer questions. Are you OK with that? (Same question as for WhatsApp on 20 Nov.)

---

## Answers

Received in writing on 2 Dec 2026 (`reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`); analysis in `ANSWERS_ANALYSIS_2026-12-02.md`.

| # | Answer | Date |
|---|---|---|
| 1 | Proportional per payment; carve FET out of a gross payment | 2 Dec 2026 |
| 2 | By itinerary, per trip: included / added / not applicable, admin override; Anthony confirms exceptions | 2 Dec 2026 |
| 3 | Credit reduces the taxable base before FET; not a payment, no reminder; Anthony confirms | 2 Dec 2026 |
| 4 | Anthony (FET-only login, no client names) and authorised admins; date and amount | 2 Dec 2026 |
| 5 | Yes (catering, transport, Wi-Fi, extras); optional FET checkbox | 2 Dec 2026 |
| 6 | Yes, adjustable per trip by admins (include / exclude, all or none) | 2 Dec 2026 |
| 7 | Photo only for now; permissions per role settings | 2 Dec 2026 |
| 8 | Client does not move; separate permanent reassignment; commission follows the trip, admins can split | 2 Dec 2026 |
| 9 | All three: referral agent, broker, or typed name | 2 Dec 2026 |
| 10 | No way to add one; add Add Referral; explain Portal Resources | 2 Dec 2026 |
| 11 | From the trip by default, editable in the builder | 2 Dec 2026 |
| 12 | Per leg: departure and arrival FBO, name, address, contact | 2 Dec 2026 |
| 13 | Keep both | 2 Dec 2026 |
| 14 | Optional: per leg / day / trip, editable, default none | 2 Dec 2026 |
| 15 | Invitation link; super admin can send or require a reset; passwords never visible | 2 Dec 2026 |
| 16 | Any top-down private jet, everywhere; logo on email templates (no image sent) | 2 Dec 2026 |
| 17 | Sofia Pro Light | 2 Dec 2026 |
| 18 | One company-wide switch; wants the event/recipient list first | 2 Dec 2026 |
| 19 | Not yet: wants details on data sent, retention, training, permissions, redaction | 2 Dec 2026 |
