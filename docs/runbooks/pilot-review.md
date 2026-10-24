# Pilot review: day 14 check-in and day 30 decision

*Milestone 8 of [the pilot-readiness PRD](../../.claude/prds/aangan-pilot-readiness.prd.md). The numbers come from the platform admin page `/admin/review/<society id>` (migration 0035); the targets are the PRD's Success Metrics. Counts only: no names, no per-person activity.*

## Before the pilot starts

- [ ] The committee has recorded its baseline (Committee → Setup → "Record where you're starting from"): last 3 months of invoices raised, paid on time, complaints, median days to fix. Without it, "+20 points" and "half the fix time" cannot be shown.
- [ ] You have opened `/admin/review/<society id>` once and it loads. (Platform admins only: your email must be in `PLATFORM_ADMIN_EMAILS`.)
- [ ] Write down the start date. Day 14 and day 30 are counted from the day the first resident joined.

## Day 14: re-check the build order

Open the review page for the society (period: start date to today) and note the six numbers. Then ask the committee three questions:

1. What did residents or staff complain about that the app could not do?
2. What did you not use, or stop using?
3. What did you go back to WhatsApp or Excel for?

Decide with this table. It is a starting point, not a law; write down your reasoning either way.

| What you see | What it suggests | What to do |
|---|---|---|
| Under 30% of flats joined | People are not getting in | Fix joining first (QR poster, `docs/runbooks/join-day.md`, sign-in and email delivery) before any feature |
| Flats joined, but few active in 7 days | Nothing pulls them back | Check notifications actually arrive (email, push); look at what the committee posts |
| Dues paid by the due date not moving | Payment is not the blocker, or reminders are not reaching people | Check reminders sent and the UPI flow with two or three residents |
| Complaints raised, few fixed | The staff side is not working | Are job links being sent? Are staff pressing "Done" with a photo? |
| Committee asks for the same missing thing twice | Real demand | Add it to the build order; this is the only way a frozen module (gate, accounting export) gets unfrozen |
| Everything is quiet | Possibly the wrong society | Talk to the committee before building anything |

## Day 30: the decision

Set the period to the first 30 days and read the page. Targets from the PRD:

| Metric | Target | Where it comes from |
|---|---|---|
| Flats joined | 60% | Review page |
| Paid by the due date | +20 points over baseline | Review page, beside the baseline |
| Median days to fix a complaint | Half the baseline | Review page, beside the baseline |
| Complaints closed with an after photo | 80% | Review page |
| Weekly active households | 50% | Review page ("active in 7 days") |
| Lobby QR to first useful screen | Under 90 s | By hand: time 5 residents per pilot |
| NPS | 40+ residents, 50+ committee | By hand: ask "how likely are you to recommend Aangan to another society, 0 to 10?" The score is (% answering 9–10) minus (% answering 0–6). Record the answers in the notes below, with no names |
| Trial → paid | 40%+ | By hand: how many pilot societies agree to pay at day 30 |

A target marked "Not enough data" on the page means the input is missing (usually no baseline); fix that before judging.

**Reading the result.** Three societies is a small sample, so treat this as a signal, not proof.
- Most targets met in most societies: write the case study, start the founding-10 offer, and plan the next phase from the product plan.
- Mixed: pick the one or two metrics that are furthest off, find the cause with the committee, fix it, and extend the pilot 2–3 weeks.
- Most targets missed, and committees say they would not pay: stop building. The assumptions about pains or price may be wrong (`docs/product-plan.md` §7.4). Go back to customer calls.

## Notes template (copy per society, keep outside the repo if it has names)

```
Society:            Start date:
Day 14 date:        Numbers:
What they asked for:
Decision at day 14:
Day 30 date:        Numbers vs targets:
NPS answers (0-10, no names):
Will they pay? (yes / no / maybe + why):
Decision:
```
