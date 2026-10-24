# First society sign-up checklist

From "yes, let's try it" to residents paying through Aangan. About a week, mostly waiting on the committee. Tick as you go.

## Before the society's trial starts (you)

Do these in order (the full list, with "done when" checks, is the owner track in [`.claude/plans/pilot-go-live.plan.md`](../../.claude/plans/pilot-go-live.plan.md)):

- [ ] **Deploys unblocked** (Netlify credits or another host), then **every pending migration applied to production before the deploy**. Code that needs a migration breaks if it goes live first.
- [ ] **Sign-in at QR-join volume:** Google consent screen published (not "testing"), and the domain + Resend live, so 100 residents can join in an hour.
- [ ] **Gemini billing on**, or `AI_ENABLED=false`: residents' photos never go to the free tier.
- [ ] **Supabase off the free plan** (free projects pause when idle).
- [ ] **Production setup** ([ADR 0010](../adr/0010-hosting-until-first-society.md)): decide the production host, create the production Supabase project (Mumbai), run `npm run setup:supabase` against it.
- [ ] **Domain and email** ([domain-setup.md](domain-setup.md)): residents log in with email codes; Supabase's built-in sender allows only 2 emails an hour, so Resend must be live first.
- [ ] **Backups** running on the production database, with a green restore test ([backup-restore.md](backup-restore.md)).
- [ ] **Privacy notice and terms** reviewed by a lawyer, replacing the drafts (`/privacy`, `/terms`).

## From the committee (send them the list on day 1)

- [ ] **Flats list:** the Excel template from Committee → Flats (block, flat, area, owner name, phone, email).
- [ ] **Opening balances:** what each flat owes or has paid in advance as of the start date.
- [ ] **Society business UPI ID:** from the society's current account, never a personal one.
- [ ] **Committee emails:** president, secretary, treasurer.
- [ ] **Maintenance rule:** flat amount or per sq ft, and the due day.
- [ ] **Where they're starting from:** the last 3 months of bills raised and paid by the due date, and complaints with how long they took to fix (register, bank statement or WhatsApp history). Without it, the pilot can't show what changed.
- [ ] **A Telugu-speaking resident** willing to review the app's Telugu.

## Setting the society up (you, about an hour)

1. [ ] `/admin` → create the society → make the president by email (they get access when they first log in).
2. [ ] As president: Committee → Flats → import the Excel. Fix any rows the import report lists.
3. [ ] Opening balances: import them, then the treasurer checks **every flat** on Committee → Flats → Opening balances (or the CSV) against their register. **Someone other than the importer signs off** (the app refuses otherwise), so the president and treasurer both need accounts. After sign-off they can't be edited, only adjusted with logged entries.
   - [ ] Committee → Get your society ready → "Record where you're starting from": enter the baseline numbers from the committee.
   - [ ] Optional: Committee → "Record the money in your bank account": the treasurer enters the bank balance at the start of a day from the statement, and a different member checks it against the statement. Until then the monthly report and Transparency show "Collected minus spent" and no bank balance. Ask the committee first whether it wants its bank balance on a report that residents forward. Once signed off it cannot be changed in the app.
4. [ ] Committee → Billing → UPI ID and payee name → the treasurer does **₹1 tests from GPay, PhonePe and Paytm** (a UPI app refusing the ID is the most likely snag; the QR is the fallback).
5. [ ] Add the maintenance rule. Don't issue invoices yet.
6. [ ] Members → give the treasurer and secretary their roles.

## Launch to residents (with the committee)

See [join-day.md](join-day.md) for the help desk, the join card and block champions; give the treasurer [treasurer-guide.md](treasurer-guide.md). Messages to post: [`docs/sales/whatsapp-messages.md`](../sales/whatsapp-messages.md).


- [ ] Print the lobby QR poster (Committee → Poster) for every block's lift lobby.
- [ ] Post in the society WhatsApp group: what Aangan is, the QR or invite link, "your flat is already listed, choose it and the committee approves you".
- [ ] The committee approves join requests daily for the first week.
- [ ] Once about half the flats have joined, issue the month's invoices (Committee → Billing → Issue invoices).

## During the 30 days

- [ ] **Day 3:** call the president. Join requests stuck? Any complaint unassigned?
- [ ] **Day 10 (due day):** sit with the treasurer for the first confirmations. Watch for UTR typos.
- [ ] **Day 14:** check usage: joined flats, complaints raised and closed, share of dues paid through Aangan.
- [ ] **Day 25:** the conversion conversation. Show the collection summary and the complaint timeline; propose Starter or Essential.
- [ ] Write down every question they ask. It goes into the FAQ and the next week's fixes.
