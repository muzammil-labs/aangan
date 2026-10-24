# Payments and billing spec

Part of the [Aangan plan](../product-plan.md). Pricing and the trial are in the plan's section 2. The decisions are recorded in [ADR 0004](../adr/0004-payments-direct-upi-then-razorpay-route.md) and [ADR 0007](../adr/0007-payment-gateway.md).

> Every fee and legal rule here is **[VERIFY]**. Gateways rarely publish full rate cards, and RBI, GST and UPI rules change. Get written quotes and a CA's sign-off before going live.

## Summary

There are two separate money flows, and they must never mix:

| | Flow A: maintenance dues | Flow B: Aangan's subscription |
|---|---|---|
| Who pays whom | Resident → **society's** bank account | Society → **Aangan's** bank account |
| Aangan's role | Software only. **Never holds the money** | Seller |
| v1 | **Direct UPI**: pay link + QR code to the society's own UPI ID; UTR check; bank-statement matching; treasurer confirms | GST invoice + payment link or bank transfer |
| Later | Razorpay **Route** (society = linked account) + **Smart Collect** (a virtual account per flat) for automatic matching | Razorpay Subscriptions / UPI AutoPay for monthly Starter plans |

## 1. Gateway comparison (India)

| | Razorpay | Cashfree | PayU | PhonePe PG | Juspay | Direct UPI (no gateway) |
|---|---|---|---|---|---|---|
| Splitting money to a third party's account | **Route** (linked accounts) | **Easy Split** | Split settlements (negotiated) | Limited | Orchestrates other gateways | n/a: money already goes to the society |
| One virtual account / UPI ID per flat | **Smart Collect** | **Auto Collect** | Limited | No | Via the underlying gateway | No (bank-statement matching instead) |
| Recurring (UPI AutoPay / e-mandate) | Yes | Yes | Yes | Yes | Yes | No |
| Payment links over WhatsApp | Yes | Yes | Yes | Yes | Via the underlying gateway | UPI intent link + QR |
| Published fees | ~2% standard plus GST; new-merchant 0% offers **[VERIFY]** | ~1.6–2% plus GST **[VERIFY]** | Negotiated, no public rate card | Not found publicly **[VERIFY]** | Enterprise pricing | **₹0** (no gateway) |
| Developer experience | Best docs and test mode | Good | Average | Improving | Enterprise-focused | Trivial |
| Fit for Aangan | **Primary** | **Backup** | If a large FM partner insists | Watch | Only at large scale | **v1** |

**Recommendation:**
- **v1:** direct UPI. No fees, no gateway approval, and money lands in the society's account immediately.
- **v2 (once the company and KYC are done):** Razorpay Route + Smart Collect.
- **Backup:** Cashfree Easy Split + Auto Collect, behind the same adapter.

## 2. Flow A: maintenance dues (resident → society)

### 2.0 Before collecting anything (onboarding)

1. **The society's business UPI ID:**
   - It must be the UPI ID / bank-issued QR of the **society's current account**, never a committee member's personal UPI. Personal IDs mix money, hit app limits and look like fraud to residents.
   - NPCI ended UPI "collect" requests (person-to-person on 1 Oct 2025; merchants from 28 Feb 2026), so intent links and QR codes are the supported way to be paid.
2. **₹1 test payments** from **GPay, PhonePe and Paytm** to that UPI ID, confirming each lands in the society's account and shows up on its statement. Do this before the first invoice.
3. **Opening balances:**
   - The treasurer's current dues and advances per flat are imported from Excel (flat, amount, as-of date, note) and booked as opening ledger entries (against the `opening_balance_equity` account; see [database.md §2.7](database.md)).
   - The committee checks them flat by flat (Committee → Flats → Opening balances, with a CSV for ticking against the register), and someone **other than the person who imported them** signs them off before go-live. The database enforces this (migration 0018).
   - Without this, every balance is wrong on day 1.
4. **Billing heads and funds:** set up as in section 2.4.

### 2.1 v1: direct UPI

**The resident's side**
1. An invoice is issued, and the resident gets a WhatsApp, push or email message with a link.
2. The invoice page shows the amount, the due date and three ways to pay, all pointing to the **society's** UPI ID:
   - **Pay with UPI app** (mobile):
     - Builds `upi://pay?pa=<society UPI ID>&pn=<society name>&am=<amount>&tn=<invoice no>&cu=INR`.
     - On iPhone it shows app buttons (GPay, PhonePe, Paytm), because a generic `upi://` link is unreliable there.
   - **QR code**: works from any phone, including when the invoice is open on a laptop.
   - **Copy UPI ID** and amount.
3. After paying, the resident enters the **12-digit UTR** (with a "where do I find this?" helper). A screenshot is optional.
   - **Screenshot reading (built, milestone 6).** With AI on, "Read it from my screenshot" fills the UTR, amount and date from the resident's own UPI screenshot (`packages/ai/src/payment.ts`; the picture is re-encoded without metadata, sent to Gemini only and not stored). It never submits: the resident checks the fields and sends, and the treasurer still confirms against the bank.
   - **Payee check, in code.** `payeeCheck` (`@aangan/core`) compares the payee UPI ID on the screenshot with the society's saved one: the same ID matches, any other ID warns the resident before they send ("this went to X, not to the society's UPI ID"). A payee name alone never produces that warning, because banks show registered names that rarely equal the society's. A screenshot saying the payment failed or is pending also warns.
   - Fair use: 20 reads per person per day (`payment_screenshot`, migration 0025). Without AI the form is the same typing form.
4. The status shows **"Payment submitted, awaiting confirmation"**. It never says "paid" until confirmed.

**The treasurer's side**
1. Uploads the society's **bank-statement CSV/XLS**. Parsers cover SBI, HDFC, ICICI, Axis and Kotak first, with a manual column-mapping fallback.
2. The system matches by UTR (exact), then by amount + date + the invoice number in the remark (suggested).
3. One-tap confirm for exact matches, a review list for partial matches, and a flag on submitted UTRs that never appear on the statement.
4. On confirmation:
   - a ledger entry is written
   - a receipt PDF is generated and sent
   - the invoice moves to paid or partially paid

**Fraud and error guards**
- A UTR is unique per society. A duplicate is rejected with "this reference was already used for flat B-402".
- Screenshots never confirm anything; they're for the treasurer's reference only.
- A submitted UTR not seen on two consecutive statements is flagged for follow-up.
- An amount mismatch is confirmed as a partial payment, never silently rounded.

**Offline payments (cash, cheque, NEFT seen in the passbook)**
- The treasurer enters it, and a second committee member approves (maker-checker).
- The receipt is marked "offline".

### 2.2 v2: Razorpay Route + Smart Collect

- The society completes KYC as a **linked account**: registration, PAN, bank proof, signatory ID.
- Each flat gets a **virtual account + UPI ID**, so any transfer to it is matched to that flat automatically, with no UTR typing.
- Card and netbanking payments go through Razorpay Checkout, and the money settles to the society's linked account. Aangan's platform fee, if any, is deducted by Route and shown on the receipt.
- Webhooks confirm payments and the ledger updates without the treasurer. The manual flow stays available for cash.

### 2.3 Rules for every flow

| Situation | Rule |
|---|---|
| Partial payment | Settled in this order: the bill the resident chose to pay (if they paid one bill), then arrears carried over, then other open bills oldest due date first; a bill left short becomes `partially_paid` (migration 0017, `app.settle_payment`) |
| Overpayment | Becomes advance credit on the flat only after arrears and every open bill are cleared, and is used automatically against the next invoice (and against arrears signed off later) |
| Paid against the wrong flat | Treasurer re-allocates; both flats' ledgers show the correction; audited |
| Late fee | Rule per society (flat amount or % per month, grace days); generated as a separate invoice line; can be waived through maker-checker |
| Refund | Direct UPI: the society refunds from its own bank and records a credit note in Aangan. Route: refund through the gateway API |
| Invoice mistakes | Invoices are never edited; a **credit note** corrects them |
| Joint owners | One flat can have several owners; the society picks the **billing contact** per flat (who gets invoices and reminders); any owner can pay |
| NRI owners | Pay by UPI from NRE/NRO accounts (supported from 10 countries; ₹1 lakh/day and 20 transactions/day; ₹5,000 in the first 24 h after UPI setup) **[VERIFY]**, or by bank transfer with the invoice number as the reference. Reminders follow the owner's time zone |
| Caretaker pays | A caretaker (a relative managing the flat) can see dues and pay; receipts go to the owner too |
| GST on maintenance | Society setting: maintenance up to ₹7,500 per flat per month is exempt for RWAs; above that (and above ₹20 lakh turnover) GST applies to the whole amount **[VERIFY with CA]** |
| Fee handling (Route) | Society setting: `absorb`, `pass_to_resident` (separate convenience-fee line for cards), or `upi_only` |

### 2.3.1 The dues statement (what a resident sees)

One read, `public.my_dues(society)` / `public.dues_statement(unit)` (migration 0017), gives each flat's statement:

| Line | Source | Shown as |
|---|---|---|
| Arrears carried over | Dues receivable not on any open invoice (opening balances) | "Arrears carried over · owed before 31 Aug 2026" |
| Each open bill | Invoice total − paid, oldest due date first | "October 2026 maintenance · INV-000060 · due 10 Oct 2026", with an Overdue / Due today / Due / Part paid chip |
| Advance in hand | Advance account credit | A negative line, "used on your next bill" |
| **To pay** | The sum of the lines above | One amount, used everywhere: Dues, Home and Ask Aangan |

- **Corrections (migration 0041):** the statement also returns the flat's last 12 *approved* balance corrections (direction, amount, the committee's reason, the day approved; no names). The Dues page lists them under "Corrections to your balance" so a resident can see why the lines changed. They are history, not extra lines: the corrected amount is already inside the arrears, bills and advance above, so the rule below is unaffected.
- **The rule:** the lines always add up to `unit_balance`. The database builds them from the same ledger sums. The screen checks it again (`statementView().adds_up`), and the PGlite tests and the resident journey test check it too.
- **Overdue:** a bill is overdue from the day after its due date (India time). The statement shows "Overdue since 10 Oct · 10 days late" for the oldest late bill.
- **Paying:** "Pay ₹5,750" pays the whole statement. The UTR goes in with no invoice (`submit_flat_utr`), and the treasurer sees "Whole statement". "Pay only October, ₹2,750" uses the bill page and `submit_utr`. A UTR waiting for confirmation is shown, but it never lowers "To pay" until it is confirmed.
- **Receipts** list arrears, each bill paid and any advance, adding up to the amount received. They can be shared as a picture (`/dues/receipts/[id]/image`, 1080×1350 PNG, read with the resident's own session) or printed.
- "How is maintenance worked out?" shows each active billing rule, for example "₹2.50 × 1,100 sq ft = ₹2,750 a month", and the due day.

### 2.4 Billing heads, funds and usage charges

Societies split costs differently per head. A Hyderabad society doubled on-time collections after moving to itemised, mixed billing.

| Head example | Split method | Notes |
|---|---|---|
| Common maintenance | Per sq ft | The usual default |
| Security, housekeeping | Equal per flat | Same service for everyone |
| Clubhouse | By usage, or excluded | Charged per booking (Phase 3) |
| Contingency | % of other heads | e.g. 10% for emergency repairs |
| **Sinking fund / corpus** | Per sq ft or fixed | Posted to **separate fund accounts**, never mixed with running expenses; shown separately on the transparency page |
| One-off assessment | Any of the above | Painting, lift replacement; its own invoice line |
| **Usage charges** (v1.x) | By meter reading or by share | Water-tanker costs (many Hyderabad apartments rely on HMWSSB tankers), water meters, generator or common electricity; readings imported from Excel or entered by staff |

Each invoice lists every head separately. GST is evaluated on the flat's total monthly maintenance, per the rule below.

## 3. Flow B: Aangan's own subscription (society → Aangan)

**Plans:** Starter ₹799/month per building · Essential ₹15/flat/month · Complete ₹25/flat/month · minimum ₹1,999/month on per-flat plans · plus 18% GST. Annual prepay is 10 months for 12. Onboarding fee ₹4,999, waived on annual prepay.

**Lifecycle**
1. **Trial** for 30 days, full product, ₹0 cost to Aangan (plan section 2.1.1, [ADR 0008](../adr/0008-free-tier-first.md)). No payment details needed.
2. **Convert:**
   - The president or treasurer picks a plan in **Settings → Plan and billing**.
   - A **GST tax invoice** (Aangan's GSTIN, the society's GSTIN if any, SAC code for SaaS **[VERIFY]**) is issued with a payment link and bank details for NEFT.
   - **"Pay after committee approval":** the society can choose "start paying from the next quarter". The account stays active, with a reminder before that quarter starts.
3. **Renewal:** invoice at T-15 days; reminders at T-7, T-0 and T+7.
4. **Unpaid:**
   - Read-only after 21 days overdue, then data kept for 90 days.
   - Deleted only after a final notice.
   - A data export is always available.
5. **Flat count changes:** billed on the flat count at the start of each period; flats added mid-period are billed from the next period (no proration surprises).
6. **TDS:** some societies deduct TDS from the invoice. Record the TDS receivable, and the invoice counts as paid when net amount + TDS = total **[VERIFY with CA]**.
7. **Cancellation and refunds:** cancel any time from Settings. Annual plans are refunded pro rata for full unused quarters if Aangan fails its uptime promise; otherwise no refund after 30 days (stated in the Terms) **[VERIFY with lawyer]**.

**Billing screens**
- **Society** (Settings → Plan and billing): current plan and flat count, next invoice date and amount, invoice and receipt PDFs, payment method or AutoPay mandate, change plan, cancel. Societies serve themselves; nobody needs to email support for an invoice copy.
- **Platform admin:** every society's billing state at a glance (trial / active / overdue / read-only), with checks for duplicate subscriptions, unmatched payments, and trials ending in 7 days.

## 4. Architecture

```
packages/payments
  ├─ ledger.ts         double-entry posting (integer paise), balance queries
  ├─ invoices.ts       issue, credit note, allocation (state machines below)
  ├─ upi.ts            UPI intent/QR builders, UTR validation
  ├─ statements/       bank-statement parsers (SBI, HDFC, ICICI, Axis, Kotak) + matcher
  ├─ gateways/
  │    ├─ types.ts     PaymentGateway interface
  │    ├─ razorpay.ts
  │    └─ cashfree.ts
  └─ reconcile.ts      nightly settlement ↔ ledger diff
```

**Gateway adapter interface:** `createPaymentLink`, `createVirtualAccount`, `createLinkedAccount`, `verifyWebhook`, `parseWebhookEvent`, `fetchSettlements`, `refund`. Switching between Razorpay and Cashfree is a configuration change, not a rewrite.

**State machines**
- Invoice: `draft → issued → partially_paid → paid`; `issued → void` (only via a credit note); `issued → overdue` (time-based).
- Payment: `submitted (UTR) → confirmed | rejected`; gateway payments `created → captured → settled`, `captured → refunded`.
- Subscription: `trial → active → past_due → read_only → closed`; `trial → read_only` if not converted.

**Never lose or double-count money**
- Store amounts as integer paise (`bigint`). Never use floating point.
- The ledger is append-only. A flat's balance is the sum of its ledger entries, never an editable field.
- Gateway webhooks land in `payment_events` (unique on the gateway's event ID), are signature-checked, and are processed idempotently.
- Client-side "success" screens never mark anything paid.
- A nightly reconciliation diffs gateway settlements and statement matches against the ledger. Any mismatch alerts the treasurer and the platform admin.
- Every money action writes to `audit_log`.

## 5. Testing

- **Unit tests:** ledger postings always balance (property tests); allocation rules; UTR validation; each bank-statement parser against real, anonymised samples.
- **Integration tests:** Razorpay and Cashfree **test mode**; replay every webhook 5 times and expect no change; out-of-order webhooks.
- **End-to-end on staging:** invoice → pay by UPI QR → UTR → statement upload → match → receipt → dashboard.
- **Before go-live:** a CA reviews the invoice formats, GST lines and ledger reports.

## 6. Billing support runbook

When a society or resident says "billing is wrong", first classify the case, then take the safest reversible action:

| Case | Typical action |
|---|---|
| Resident paid but still shows due | Find the UTR. If it's on the statement, confirm; if not, ask for a bank-app screenshot showing it; never confirm on a screenshot alone |
| Paid twice | Confirm both; the second becomes advance credit; the society refunds directly if asked |
| Paid to the wrong society / UPI ID | Not recoverable through Aangan; help them contact their bank; check whether the society's UPI ID shown was correct (possible fraud: escalate SEV1) |
| Society disputes our invoice | Check flat count and plan; issue a credit note if wrong; never edit an invoice |
| Society wants to cancel | Cancel in-app; offer an export; log the reason |
| Failed AutoPay renewal | Send the payment link; grace period as in section 3 |

Every case ends with: the customer's state, the action taken, the revenue impact, a short follow-up message, and a backlog item if the product caused it.

## 7. Compliance checklist **[VERIFY]**

- [ ] Aangan never receives residents' money (RBI payment-aggregator rules).
- [ ] Gateway contracts list Aangan as a platform and societies as linked accounts (Route).
- [ ] GST registration and invoice format (GSTIN, SAC, place of supply, tax breakup).
- [ ] TDS handling on receipts from societies.
- [ ] Invoices, receipts and ledger kept 8 years.
- [ ] Terms of Service, Refund Policy and Privacy Policy pages published (gateways require them before activation).
