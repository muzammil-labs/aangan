# 0009: Launch through the installable web app; store listings follow and meet store rules

**Status:** Accepted, 2026-10-19

## Context
The plan promised an Android app on the Play Store on launch day (about day 18). Research found three constraints:
- Google Play makes new **personal** developer accounts run a closed test with **12 testers for 14 continuous days** before production. **Organisation** accounts (registered with a D-U-N-S number) are exempt.
- Apple rejects apps that only wrap a website (**guideline 4.2**). Offering a third-party login such as Google requires an equivalent privacy-focused option, in practice **Sign in with Apple (4.8)**. Apps that create accounts must offer **in-app account deletion (5.1.1(v))**.
- Google Play requires account deletion both in the app and through a web link, plus an accurate Data safety form.

## Decision
- **Day 18 launch = the installable web app (PWA)**, which works on every phone with no store review. Residents add it to the home screen from the society's QR code.
- **Android:**
  - Publish under a Google Play **organisation** account as soon as the company's free D-U-N-S number arrives.
  - If that isn't ready, register a personal account in week 1 and run the 12-tester closed test from day 4 with pilot residents.
  - Expected listing: days 18–25.
- **iPhone (month 3):** the Capacitor app must offer real native value:
  - push notifications and camera
  - a branded offline screen and cached Home/Dues/Notices
  - Face ID / fingerprint unlock
  - native share sheet and app links
- **Login on iPhone:** Sign in with Apple is offered wherever Google sign-in is.
- **Account deletion** is available in the app (Profile → Delete account) and at `/account/delete` on the website, with financial records kept as the law requires, as stated in the Data safety form and the privacy policy.
- Store names: "Aangan: Society Manager" (an unrelated iPhone app called "Aangan — Home Manager" exists).

## Consequences
- Launch day doesn't depend on store review. Store listings add trust a week or two later.
- **The D-U-N-S number and an organisation account become paperwork items in week 1–2** (after incorporation).
- The iPhone app needs a little native work beyond wrapping; it's budgeted in Phase 2.
- Details: [specs/auth.md §11](../specs/auth.md), [specs/architecture.md §6](../specs/architecture.md), [specs/platform.md](../specs/platform.md).

## Update (2026-10-19)
The build was condensed to one week ([one-week-build.md](../one-week-build.md)). The installable web app now launches on **day 7**, the Android listing moves to **week 2**, and the iPhone app stays at month 3. The rest of this decision is unchanged.

