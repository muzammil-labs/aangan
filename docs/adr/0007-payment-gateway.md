# 0007: Payment gateway: Razorpay primary, Cashfree backup, behind an adapter

**Status:** Accepted, 2026-10-19

## Context
After v1's direct-UPI flow ([ADR 0004](0004-payments-direct-upi-then-razorpay-route.md)), societies need automatic matching of residents' payments, and card/netbanking options, while the money still settles straight to each society's own account. Aangan also needs to collect its own subscription fees, including UPI AutoPay for monthly plans. Indian gateways rarely publish full rate cards, and fees and RBI rules change.

## Decision
- **Razorpay** is the primary gateway:
  - **Route:** each society is a KYC'd linked account; money settles to the society.
  - **Smart Collect:** a virtual account and UPI ID per flat, for automatic matching.
  - **Payment Links** and **Subscriptions / UPI AutoPay** for Aangan's own billing.
- **Cashfree** (Easy Split + Auto Collect) is the backup.
- All gateway code sits behind one `PaymentGateway` interface in `packages/payments`: payment links, virtual accounts, linked accounts, webhook verification and parsing, settlements, refunds. Switching is a configuration change.
- PayU, PhonePe PG and Juspay are reconsidered only if a large partner requires them or pricing changes materially.
- Comparison and flows in [specs/payments.md](../specs/payments.md).

## Consequences
- Needs Aangan's company registration, current account and gateway KYC, plus each society's KYC, before going live. v1 doesn't wait for this because it uses direct UPI.
- Webhooks are the source of truth and must be idempotent; reconciliation runs nightly.
- Fees are paid by the society or the resident according to a per-society setting, never by Aangan.
