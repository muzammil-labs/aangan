# Demo society: Lakeview Residency

A realistic society for showing Aangan to committees, built by `npm run db:seed-demo` (after `npm run setup:supabase`). Source: `packages/db/seed/demo-society.sql`, tested in `packages/db/tests/demo-seed.test.ts`.

## What's in it

- **120 flats:** blocks A, B and C, 10 floors, 4 flats a floor (1,100–1,650 sq ft).
- **Committee:** Asha Reddy (president, flat A-101), Tariq Khan (treasurer), and resident Ravi Kumar (flat B-304).
- **Staff:** Suresh (plumber), Ramesh (electrician), Lakshmi (housekeeping), Venkat (security), Otis lift service.
- **Money:**
  - maintenance at ₹2.50 per sq ft (₹2,750–₹4,125 a flat)
  - arrears on about a dozen flats, signed off
  - this month's 120 invoices; most paid and confirmed, **three waiting in the treasurer's queue**, the rest unpaid (including Ravi's B-304, kept unpaid for the payment demo)
- **Complaints in every state:**
  - an in-progress plumbing leak
  - an **overdue** lift breakdown and an **overdue** unassigned gate light
  - an open pest complaint
  - a resolved garbage complaint waiting for confirmation
  - a closed, 5-star water-pressure complaint
  - an assigned parking issue
- **Notices:** a pinned tank-cleaning notice, the dues reminder, and a Diwali get-together.

Everything was created through the app's own database functions, so the ledger balances and every screen shows real numbers.

## Logging in

The three logins are `+` aliases of the first email in `PLATFORM_ADMIN_EMAILS`, so every login code arrives in your inbox:

| Role | Email | Use it to show |
|---|---|---|
| President | `you+president@gmail.com` | Committee overview, assigning complaints, members, notices, poster |
| Treasurer | `you+treasurer@gmail.com` | Payments queue, confirming a payment, receipts, dues and defaulters |
| Resident (B-304) | `you+resident@gmail.com` | Raising a complaint with a photo, paying dues, receipts, inbox |

Use three browser profiles (or one normal and two private windows) to stay logged in as all three during a demo.

## UPI ID and the ₹1 test

The demo society has **no UPI ID** unless you set `DEMO_UPI_ID` before seeding: a made-up ID could belong to a real stranger. To pay ₹1 for real, log in as the president → Committee → Billing → "Where residents pay" → enter **your own** UPI ID, then pay B-304's invoice from your phone.

## Resetting

The seed refuses to run twice. To start fresh, create a new Supabase project (or delete the society's rows in the SQL editor in order: payments and ledger rows are append-only, so a new project is simpler) and run `npm run db:seed-demo` again.
