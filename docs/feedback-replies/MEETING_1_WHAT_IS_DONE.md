# What we fixed from your feedback

**Meeting, 2 December 2026** · Everything below is built, checked and ready for you to try.

How to read it: **You said** → **What it does now** → **Where to see it**.

---

## 1. Money and Settings

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 1 | New quotes ignore my Settings | Every new quote uses your default markup, FET rate, validity and terms. This applies to every broker, not just admins | **Quotes → New Quote** (values come from **Settings**) |
| 2 | A deposit can be bigger than the quote | The deposit can't be more than the quote total, and the form shows the maximum | **Quotes → New / Edit Quote**, Deposit field |
| 3 | An Instant Estimate turns into a quote with $0 profit | The estimate goes in as the operator's cost, with your default markup on top | **Instant Estimate → Create Quote** |
| 4 | "Outstanding AR $0" hides money still owed | A new figure, **"Not yet invoiced"**: booked trips that haven't been invoiced yet | **Dashboard** and **Reports**, beside Outstanding AR |
| 5 | Empty legs say "0 matched" beside "1 match" | One count used everywhere | **Empty Legs** tiles and cards, **Dashboard** |

## 2. Small fixes

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 6 | Client requirements show up as terms on the client's quote | They go to the quote's **internal notes**, which the client never sees | **Quotes → New Quote**, Internal notes |
| 7 | Same airport for departure and arrival is accepted | Refused everywhere (lead, enquiry, quote, trip) | Any From / To field |
| 8 | Made-up figures on the sign-in page | Removed | **Sign-in page** |
| 9 | No quick way to book from a quote | **Book Trip** is in each quote's menu | **Quotes** list → row menu (⋯) |
| 10 | The timeline uses technical field names | It writes plain words, e.g. "updated phone and email". Client payments now appear on it too | **Clients → a client → Timeline** |
| 11 | Confusing error messages and lists | Clear messages for airport coordinates, one list of lead stages, and aircraft years allowed up to the current year | **Airports**, **Leads**, **Aircraft** forms |
| 12 | "Passenger Names" in the checklist does nothing | It opens the passenger list for editing | **Trips → a trip → checklist** |
| 13 | The Ask AI button covers the page | It now sits in the top bar | Top bar, on every page |
| 14 | "Avanode" is misspelled | Corrected to Avinode, and the link goes to avinode.com | **Trips → a trip → Contract card** |

## 3. Workflow rules

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 15 | Commission payouts leave no record | **Mark Paid** asks how it was paid and for the reference, then asks you to confirm. The referral agent sees the date, method and reference in their portal | **Commissions → Mark Paid**; **Portal → Commissions** |
| 16 | Commissions never leave "Pending" | A commission becomes **Earned** by itself when its trip is completed | **Commissions** |
| 17 | Trips get confirmed before the operator says yes | A trip can't be **Confirmed** until the operator has confirmed and a departure time is set. The page lists what's missing | **Trips → a trip → Confirm** |
| 18 | Unpaid operators are easy to miss | Completing a trip **warns** you if the operator isn't fully paid or part of the trip isn't invoiced. It never stops you | **Trips → a trip → Complete** |
| 19 | The client's stage doesn't follow what happens | The client moves to **Quoted** when a quote is sent and to **Active / Won** when they book. Both changes show on the timeline. The client page shows their latest trip | **Clients → a client** |
| 20 | Editing a trip that is waiting for approval is awkward | **Edit financials** button on the approval banner | **Trips → a trip waiting for approval** |
| 21 | There's nowhere to say what "Other" lead source means | A text box appears when the source is "Other" | **Clients / Leads → Lead source** |
| 22 | No way to note whether an operator needs an OA | **OA required**: Yes / No / Not set | **Operators → an operator** |

## 4. Trip details

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 23 | A quote has only one photo | **Interior and exterior** photos, both picked from the photo library. They carry on to the itinerary | **Quotes → New Quote**; the quote and itinerary PDFs |
| 24 | No passenger weight | **Weight (lb)** for each passenger | **Trips → Passengers** |
| 25 | No luggage information | **Bags** and **total weight**. These go to the operator and **never** appear on the client's documents | **Trips → Luggage** (also on trip requests) |
| 26 | Turning a request into a trip means retyping everything | **Convert to Trip**: one click and everything is filled in | **Trip Requests → a request → Convert to Trip** |
| 27 | Regular passengers have to be retyped every time | Passengers from the client's past trips are offered with one click: name, date of birth, weight and passport. The broker is asked to check the passport is still current | **Trips → Passengers → saved passengers** |

## 5. New look for emails and PDFs

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 28 | Emails look plain or broken | Every email is redesigned: clean, aligned, easy to read on a phone | Any email the system sends |
| 29 | Your logo and details are missing | Your logo and company details from Settings appear on every email and PDF | **Settings** (logo and company details); any email or PDF |
| 30 | PDFs look basic | Quote, itinerary, invoice and report PDFs share one premium design | Download any of them |

## 6. Emails you can rely on

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 31 | "Ask an Operator" says "sent" but sends nothing | It emails the operator for real, and the email is kept in Sent | **Operator Sourcing → Ask an Operator** |
| 32 | A quote stays "Sent" even when the email failed | If an email fails, the quote, itinerary or invoice goes back to unsent and the broker is told | Quotes / Itineraries / Invoices; the 🔔 bell |
| 33 | I can't email an invoice | Any invoice can be emailed to the client with its PDF attached | **Invoices → an invoice → Email** |
| 34 | "Receivables" is confusing | Renamed **Invoices**, under Finance | Sidebar → **Finance → Invoices** |
| 35 | I can't see payment due dates | Invoice due dates and operator payment due dates are on the calendar, in two colours | **Schedule** |

## 7. Notifications

| # | You said | What it does now | Where to see it |
|---|---|---|---|
| 36 | I want to be told when things happen | A **notification bell** with a list of what's new | Top bar 🔔, and the **Notifications** page |
| 37 | I want notifications by email too | Each notification also arrives by email | Your inbox |
| 38 | I want to know about every booking | You and your admins are notified of **every** booking | 🔔 bell and email |

---

**Still waiting for your answers:** your font and jet image (for item 30), and who can turn notification emails off (for item 37). Both are in the questions file.
