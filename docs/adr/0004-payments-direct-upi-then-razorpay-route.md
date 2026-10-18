# 0004: Dues go straight to the society — direct UPI first, Razorpay Route later

**Status:** Accepted, 2026-10-19

## Context
Residents pay maintenance to their society, not to Aangan. Collecting that money into Aangan's account and paying it out would make Aangan a payment aggregator, which needs RBI authorisation. Launching fast also means not waiting on gateway onboarding.

## Decision
- **Aangan never holds residents' money.**
- **v1:** invoices carry a **UPI intent link** (`upi://pay?pa=<society UPI ID>&am=<amount>&tn=<invoice no>`) that pays the society's own account directly, with no gateway and no fee. The resident submits the UTR; the treasurer confirms it, which writes the ledger entry and issues the receipt.
- **Later:** **Razorpay Route** (each society is a KYC'd linked account) plus **Smart Collect** (a virtual account/UPI ID per flat) for automatic matching. Cashfree Easy Split is the fallback.
- All money is stored as integer paise in a double-entry ledger. Invoices and receipts are immutable; corrections are credit notes. Gateway webhooks are signature-verified and processed idempotently.

## Consequences
- v1 needs no company registration, gateway approval or fees.
- v1 confirmation is manual (one tap per payment for the treasurer); automatic matching arrives with Route.
- Legal review of the payment flow is still required before Route goes live.
