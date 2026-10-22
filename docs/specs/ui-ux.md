# UI/UX spec

Part of the [Aangan plan](../product-plan.md). The tokens are implemented in [`packages/ui/src/styles/theme.css`](../../packages/ui/src/styles/theme.css).

## Summary

- **Who it's for:** residents on mid-range Android phones (and many iPhones in the IT corridor), elderly residents, busy committee members on laptops, and guards with little time.
- **Brand:** colours, logo, voice, terminology and messaging are in [brand-guidelines.md](../brand-guidelines.md).
- **Style:** minimal and calm. The ui-ux-pro-max design-system search for "community management SaaS, residential, trust, mobile" recommended a minimal/Swiss style with **Plus Jakarta Sans**, little motion and standard density, which is what Aangan uses.
  - The tool suggested trust-blue with an orange accent.
  - Aangan uses the founder-chosen **Courtyard teal + marigold**, the same "calm primary, warm accent" pattern.
- **Three-tap rule:** raising a complaint, paying dues and approving a visitor each take at most three taps from the home screen.
- **Language first:** English, తెలుగు, हिंदी and اردو (right-to-left) are designed in from the start, not translated in afterwards.
- **Accessibility:** WCAG 2.2 AA. Every text colour pair below has been checked.

## 1. Design tokens

`packages/ui/src/styles/theme.css` has three layers: **primitives** (`--palette-*`, raw values), **semantic** (`--color-*` in `@theme`, re-pointed for dark mode) and **component** (`--spacing-control` 44px, `--spacing-control-dense` 36px, radii). Components use semantic utilities only; `palette.ts` mirrors the few primitives that QR codes and printed pages need. `packages/ui/tests/tokens.test.ts` fails the build if any text/background pair below drops under WCAG AA in either theme.

### Colour (light / dark)

| Token | Light | Dark | Use |
|---|---|---|---|
| `brand` / `primary` | `#0F766E` | `#2DD4BF` | Primary buttons, active tab, links |
| `brand-strong` | `#134E4A` | `#99F6E4` | Text on brand tints |
| `brand-soft` / `secondary` | `#F0FDFA` | `#042F2E` | Tinted chips, selected rows |
| `brand-surface` / `on-brand-surface` | `#0F766E` / `#FFFFFF` | `#042F2E` / `#CCFBF1` | Headers and hero bands |
| `marigold` | `#F59E0B` | `#FBBF24` | Decoration only (icons, highlights). **Never text on white (2.15:1)** |
| `marigold-soft` / `marigold-strong` | `#FEF3C7` / `#92400E` | `#451A03` / `#FDE68A` | "Due soon", "Assigned" and celebration chips |
| `background` | `#FAFAF7` | `#0C0A09` | Page |
| `card` | `#FFFFFF` | `#1C1917` | Cards, sheets |
| `foreground` / `muted-foreground` | `#1C1917` / `#57534E` | `#FAFAF9` / `#A8A29E` | Body / supporting text |
| `border` | `#E7E5E4` | `#292524` | Decorative hairlines only |
| `input` | `#8F8A85` | `#78716C` | **Form-field borders** (must reach 3:1, WCAG 1.4.11) |
| `success` / `warning` / `destructive` | `#15803D` / `#B45309` / `#B91C1C` | `#4ADE80` / `#FBBF24` / `#F87171` | Status only; always with an icon or label, never colour alone |

**Measured contrast (WCAG 2.x):**

| Pair | Light | Dark | Result |
|---|---|---|---|
| Body text on page | 16.7:1 | 18.9:1 | AA |
| Muted text on card | 7.6:1 | 6.9:1 | AA |
| Text on primary button | 5.5:1 | 7.8:1 | AA |
| Brand-surface header text | 5.5:1 | 12.8:1 | AA |
| Brand-strong on brand-soft | 9.1:1 | 11.5:1 | AA |
| Marigold-strong on marigold-soft | 6.4:1 | 12.0:1 | AA |
| Destructive on card | 6.5:1 | 6.3:1 | AA |
| Success / warning on card | 5.0:1 | — | AA |
| Form-field border on card | 3.4:1 | 3.7:1 | Meets 3:1 for controls |

### Typography

| Script | Font | Notes |
|---|---|---|
| Latin | **Plus Jakarta Sans** (next/font, self-hosted) | Weights 400 / 500 / 600 |
| Telugu | **Noto Sans Telugu** | Line height 1.6–1.7; text runs about 30% longer than English, so leave room |
| Devanagari (Hindi) | **Noto Sans Devanagari** | Line height 1.6 |
| Urdu | **Noto Nastaliq Urdu** | Line height 2.0 (tall script); right-to-left layout; 1–2 px larger than Latin at the same size |
| Numbers and money | Plus Jakarta Sans with tabular figures | `₹1,25,000` (Indian grouping) through `Intl.NumberFormat('en-IN')` |

| Style | Size / line height | Weight |
|---|---|---|
| Display (marketing) | 36–48 / 1.1 | 600 |
| H1 (screen title) | 24 / 1.25 | 600 |
| H2 (section) | 18 / 1.35 | 600 |
| Body | **16** / 1.5 | 400 |
| Small / meta | 14 / 1.45 | 400 |
| Caption (never for important info) | 12 / 1.4 | 500 |

Body text is never below 16 px on mobile. A **Large text** setting (+2 steps) is offered for elderly residents.

### Space, shape, depth, motion

- **Spacing:** 4 px grid, using 4, 8, 12, 16, 24, 32, 48. Screen edge padding is 16 px on mobile and 24 px on desktop.
- **Shape:** radius 12 px for cards and sheets, 10 px for buttons and inputs, full for chips and avatars.
- **Elevation:** flat. Cards use a hairline border; only sheets and menus get a soft shadow.
- **Touch targets:** at least **44 × 44 px**, with 8 px between targets. Guard screens use at least 64 px.
- **Motion:**
  - 150 ms for small feedback, 200–250 ms for sheets and page transitions, with ease-out curves.
  - At most 1–2 animated elements per view.
  - All non-essential motion is off under `prefers-reduced-motion`.
  - Signature moments: the AI bounding-box reveal on a complaint photo, and a short "Paid ✓" tick.
- **Icons:** Lucide only, 20–24 px, never emoji. Icon-only buttons get an `aria-label`.

## 2. Navigation

| Surface | Pattern |
|---|---|
| **Resident app** (mobile) | Bottom tabs, 5 at most: **Home · Helpdesk · Dues · Notices · More**. The society/flat switcher sits in the Home header |
| **Committee** (desktop) | Left sidebar: Dashboard, Approvals, Helpdesk, Billing, Payments, Residents, Notices and polls, Documents, Staff, Audit log, Settings |
| **Committee** (mobile) | The resident tabs plus a **Manage** tab that opens the committee sections |
| **Staff** | One "My jobs" list → job detail → close with a photo |
| **Guard tablet** (gate module) | One screen, three huge buttons: **Visitor · Delivery · Staff in/out**, then a flat keypad |
| **Platform admin** | Separate `/platform` area with its own layout and a red environment banner |

**Today screens (milestone 4, built 21 Oct 2026).** Home is the resident's Today: "Needs you" first (each flat's dues with its working and one Pay button, then polls the flat hasn't voted on), then their open complaints as progress dots with the line under them (who, when, what next), then the society this month and the newest notice. The committee overview is the committee's Today: one "Needs a decision" queue (opening balances to sign off, payments to check against the bank, expenses another person recorded, overdue complaints, join requests with Approve/Reject in place) beside "This month" (collected, overdue flats, fixed on time, notice read). Each queue appears only for the people whose permission acts on it. Each screen is built from one function call (`resident_today`, `committee_today`, migration 0023); Home also reads the dues statement in parallel, so its "To pay" is the one on the Dues screen. Not built yet: voice and camera shortcuts on Today, and "Confirm all" for bank-matched payments.

**Monthly report, "Aangan Clear" (milestone 5, built 21 Oct 2026).** `/reports` lists the last six months and `/reports/YYYY-MM` is that month's one-page report for every member: collected, billed and share paid, spent by category, the society fund (start and end), what is still owed (with flats and advance held), complaints raised, fixed and fixed on time, and the contracts running. It prints to A4 (the browser's "Save as PDF") and `/reports/YYYY-MM/image?lang=en|te` is a 1080×1350 picture for the WhatsApp group; on phones the share button hands the picture itself to the share sheet, one button per language. The sheet is black on white in both themes. Every figure comes from `monthly_report` (migration 0024), never from a model, and the page says "Checked: every figure here matches the society's ledger" only when three ledger cross-checks all hold, otherwise "Not checked", plainly. Telugu is a draft until the reviewer signs it off. The picture draws with bundled fonts (`apps/web/assets/fonts/`), so it never needs a network fetch. Not built: Hindi and Urdu versions, emailing the report automatically, a login-free public link.

- Back always works (browser and Android back).
- Every screen has a shareable deep link, so a WhatsApp message opens the exact invoice or ticket.

## 3. Key flows

### 3.1 Join a society (resident, about 60 seconds)
1. Scan the lobby QR code or tap the WhatsApp invite.
2. Pick a language (with the phone's language pre-selected).
3. **Log in with WhatsApp** (reverse OTP), or use email.
4. Pick tower → flat → "I'm the owner / tenant / family member".
5. Approved instantly if the phone matches the imported list; otherwise a "waiting for approval" screen saying who will approve.
6. Privacy notice with consent toggles → Home.

### 3.2 Raise a complaint (three taps)
1. Home → **Report a problem** (the big primary button).
2. **Take photo** or type, or hold the mic button to speak (Telugu/Hindi/Urdu supported).
3. The AI suggests the category, "common area or my flat", and the priority. The user can change any of them, with location defaulting to their flat or a tower picker → **Submit**.

After submitting, a ticket timeline shows: Raised → Assigned to *Ravi (plumber)* → Due by 6 pm → In progress → Fixed (with an after-photo) → Rate it.

### 3.3 Pay dues (v1 direct UPI)
1. The Dues tab shows the outstanding amount in big type, with a breakdown underneath.
2. **Pay ₹3,500 with UPI** opens the app chooser. On a laptop it shows a QR code instead.
3. On return: "Enter the 12-digit UTR from your UPI app", with a picture showing where to find it → status "Awaiting confirmation" → a receipt arrives when the treasurer confirms.

### 3.4 Treasurer confirms payments
1. **Payments → Upload bank statement.**
2. Results: "38 matched automatically · 3 need review · 2 UTRs not found".
3. Confirm all → receipts sent → dashboard updated.

### 3.5 Committee dashboard (desktop first screen)
- **Cards:** collection this month (% and ₹), open complaints (overdue in red), pending approvals, cash position.
- **Lists:** "Needs your action" (approvals, maker-checker requests), complaints breaching their deadline, defaulters over 60 days.

## 4. States and forms

**Building blocks (`@aangan/ui`):** `Input`, `Textarea`, `NativeSelect`, `Button` are 44px tall by default with 16px text on phones (iOS zooms into anything smaller); `Button size="sm"` tightens to 36px only from `md`. `Label` for every field, `Alert` for every form message (`error` is announced at once, the rest politely), `SubmitButton` for pending state. Pages don't set heights or text sizes on these.

- **Empty states** invite an action, for example "No complaints yet. Something broken? Report it" with a button. Never a blank screen.
- **Loading:** skeletons that keep the layout stable (no layout shift) with `aria-busy`; spinners only for actions shorter than 1 second.
- **Errors** say what happened and what to do next, in the user's language, with a request ID for support. Never raw error codes.
- **Offline:** cached Home, Dues and Notices; forms queue submissions with an "Will send when you're back online" banner.
- **Forms:**
  - Visible labels (never placeholder-only).
  - Validation on blur, with the error under the field linked by `aria-describedby`.
  - After a failed submit, focus moves to an error summary at the top.
  - Keyboards: `inputmode="numeric"` for phone, amount, UTR and PIN.
  - `autocomplete="one-time-code"` and paste allowed on code fields.
- **Money:** always `₹` with Indian grouping; negative balances in words ("₹500 advance credit"), never as minus signs.

## 5. Accessibility (WCAG 2.2 AA)

- [ ] Contrast as measured in section 1; no information carried by colour alone.
- [ ] Keyboard: every action reachable, focus visible, focus never hidden under sticky bars (2.4.11).
- [ ] Touch targets at least 44 px (2.5.8 asks for 24; Aangan goes further).
- [ ] Accessible authentication: paste, password managers and passkeys work (3.3.8).
- [ ] No drag-only interactions (2.5.7).
- [ ] Screen-reader labels on icon buttons, live regions for status changes ("Payment confirmed").
- [ ] Text resizes to 200% without breaking; the Large-text setting works.
- [ ] Reduced motion respected.
- [ ] Each release is checked with TalkBack on Android and VoiceOver on iPhone for the four key flows.

## 6. Languages

- **Library:** `next-intl` with ICU messages (plurals, gender), one catalogue per language in `packages/i18n`.
- **Right-to-left (Urdu):**
  - `dir="rtl"` on `<html>`.
  - Logical CSS only: Tailwind `ms-/me-/ps-/pe-/start-/end-`, never `ml-/mr-`.
  - Directional icons (arrows, chevrons) mirror; brand marks and numbers don't.
- **Dates and numbers** come from `Intl` APIs with the `en-IN` / `te-IN` / `hi-IN` / `ur-IN` locales.
- **Translation workflow:**
  - English is the source.
  - New strings fail CI if any catalogue is missing a key (`ecc:i18n-sync` pattern).
  - Telugu and Urdu translations are reviewed by native speakers before release.
  - A glossary keeps terms like "maintenance", "dues" and "committee" consistent.
- **Text expansion:** components are tested with a pseudo-locale that makes strings 40% longer.

## 7. Writing style

- Plain words, short sentences, sentence case, no jargon ("dues", not "receivables").
- Buttons start with a verb and are 1–3 words: "Pay ₹3,500", "Report a problem", "Approve".
- Confirmations are past tense ("Payment submitted"). Errors name the fix ("That UTR was already used for B-402. Check the number.").
- Address the resident as "you". The app never says "I".

## 8. Research and validation

- Before each module ships, run a 20-minute hallway test with **5 residents** (including at least one aged 60+ and one Telugu-first reader) and **2 committee members**.
- Measure task success and time for the four key flows. Fix anything below 80% success before release.
- Product analytics (PostHog) funnels for join → first complaint, invoice → paid, with session replay that masks all text inputs.

## 9. Pre-release checklist (per screen)

- [ ] Uses tokens only (raw hex only in `palette.ts` for print and QR).
- [ ] Light and dark both checked.
- [ ] Works at 360 px wide with no horizontal scroll; also checked at 768 and 1280.
- [ ] Empty, loading, error and offline states designed.
- [ ] Strings in all catalogues; checked in Telugu and Urdu (RTL).
- [ ] Touch targets, focus order and labels checked.
- [ ] No emoji as icons; Lucide icons with labels.
- [ ] Performance: under 200 KB JS for resident routes; LCP under 2.5 s on a mid-range Android over 4G.
