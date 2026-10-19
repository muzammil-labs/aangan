# Brand Guidelines v1.0

> Last updated: 2026-10-19
> Status: Active. Source of truth for Aangan's look, voice and messaging. The tokens themselves live in `packages/ui/src/styles/theme.css`; keep this file and that one in step. UI rules: [specs/ui-ux.md](specs/ui-ux.md).

## Quick Reference

| Element | Value |
|---------|-------|
| Primary Color | #0F766E (Courtyard teal) |
| Secondary Color | #F59E0B (Marigold) |
| Primary Font | Plus Jakarta Sans |
| Voice | Clear, Fair, Neighbourly, Calm |
| Name | **Aangan**: the open courtyard a household shares, a word Hindi, Urdu and Telugu speakers all know |
| Promise | Your society, run transparently. |

---

## 1. Color Palette

### Primary Colors

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Courtyard teal | #0F766E | rgb(15,118,110) | Primary buttons, links, focus ring, header surface, logo tile |
| Teal strong | #134E4A | rgb(19,78,74) | Hover/pressed, text on teal soft |
| Teal soft | #F0FDFA | rgb(240,253,250) | Selected states, icon wells, secondary buttons |

### Secondary Colors

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Marigold | #F59E0B | rgb(245,158,11) | The logo's sun; highlights only. Never text on white (2.1:1) |
| Marigold soft | #FEF3C7 | rgb(254,243,199) | Badges such as "30-day free trial" |
| Marigold strong | #92400E | rgb(146,64,14) | Text on marigold soft |

### Neutral Palette

Warm stone neutrals, so screens feel like a home rather than a bank.

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Background | #FAFAF7 | rgb(250,250,247) | Page background, app-icon arch, install splash |
| Surface | #FFFFFF | rgb(255,255,255) | Cards, popovers, printed receipts and posters |
| Text Primary | #1C1917 | rgb(28,25,23) | Headings, body text |
| Text Secondary | #57534E | rgb(87,83,78) | Captions, helper text (7.2:1 on background) |
| Border | #E7E5E4 | rgb(231,229,228) | Card edges, dividers |
| Input border | #8F8A85 | rgb(143,138,133) | Form fields (3:1, WCAG 1.4.11) |

### Semantic Colors

| State | Hex | Usage |
|-------|-----|-------|
| Success | #15803D | Paid, resolved, confirmed |
| Warning | #B45309 | Pending, due soon |
| Error | #B91C1C | Errors, rejected, destructive actions |
| Info | #0F766E | Information uses the brand teal; no separate blue |

### Accessibility

- Every pair meets WCAG 2.2 AA: body text 4.5:1, large text and UI parts 3:1. Teal #0F766E on white is 5.5:1.
- Dark mode has its own tuned values (teal #2DD4BF on #0C0A09, and so on) in `theme.css` under `prefers-color-scheme: dark`. Never reuse a light hex in dark mode.
- Colour never carries meaning alone: statuses always have a word ("Paid", "Overdue").
- In components use tokens (`bg-brand`, `text-muted-foreground`), never raw hex. The exception is printed documents (receipts, the lobby poster), which stay light in any theme.

---

## 2. Typography

### Font Stack

```css
--font-heading: 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif;
--font-body: 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif;
--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
```

Mono is only for things people copy or compare digit by digit: UTRs, receipt numbers, UPI IDs.

**Marketing headlines** (landing page, deck, banners) use **DM Serif Display**, with one accent phrase in italic brand teal ("Get issues *actually fixed.*"). The app itself never uses the serif.

### Type Scale

| Element | Size (Desktop) | Size (Mobile) | Weight | Line Height |
|---------|----------------|---------------|--------|-------------|
| H1 (landing) | 48px | 36px | 600 | 1.2 |
| H1 (app page) | 24px | 24px | 600 | 1.3 |
| H2 | 18px | 18px | 600 | 1.35 |
| Body | 16px | 16px | 400 | 1.5 |
| Small / UI | 14px | 14px | 400–500 | 1.5 |
| Caption | 12px | 12px | 400–500 | 1.4 |

Amounts use Indian grouping and the rupee sign, with paise only when there are any: **₹1,25,000**, **₹3,000.50** (`formatRupees`). Dates read "19 Oct 2026".

### Font Loading

`next/font/google` self-hosts Plus Jakarta Sans with `display: swap`. Nothing is fetched from Google at runtime, which keeps the CSP strict.

---

## 3. Logo Usage

### Variants

| Variant | Where | Code |
|---------|-------|------|
| Mark + wordmark | Login, join, welcome | `<Logo />` (`apps/web/components/app/logo.tsx`) |
| Reversed | On the teal header and landing hero | `<Logo tone="reversed" />` |
| Print | Receipts and the lobby poster (always white paper) | `tone="print"` |
| Mark only | App icons, favicon, small spaces | `<LogoMark />`, `app/icon.svg`, `public/icons/*` (from `scripts/generate-icons.mjs`) |

The mark is a courtyard arch with a marigold sun inside, standing on a threshold line, on a rounded teal tile.

### Clear Space

At least a quarter of the mark's height on every side, never less than 8px. The wordmark sits 8px from the mark (`gap-2`).

### Minimum Size

| Format | Minimum |
|--------|---------|
| Mark + wordmark | 96px wide |
| Mark alone (UI) | 20px |
| Favicon | 16px (the SVG favicon scales) |
| Maskable app icon | Mark inside the central 76% safe zone |

### Don'ts

- Don't recolour the mark outside the three tones, or make the sun anything but marigold.
- Don't stretch, rotate, outline, shadow or add gradients.
- Don't put the brand-tone mark on the teal surface, where it disappears; use reversed.
- In running text the name is **Aangan**: not "AANGAN", "aangan" or "Aangan App". Small-caps eyebrow labels are fine.
- Don't place the logo over a resident's photo.

---

## 4. Voice & Tone

### Brand Personality

Aangan sounds like the committee member everyone trusts: organised, plain-spoken, fair to everyone and never quick to blame.

- **Clear:** short sentences, everyday words, one idea per message.
- **Fair:** the same facts for everyone. We show numbers, not opinions.
- **Neighbourly:** warm and human, not chatty. We're among neighbours, not customers.
- **Calm:** money and repairs are stressful. We never alarm, scold or rush.

### Voice Chart

| Trait | Description | Do | Don't |
|-------|-------------|-----|-------|
| Clear | Say what happened and what to do next | "Payment confirmed. Your receipt is ready." | "Your transaction has been successfully processed." |
| Fair | Facts, not judgement | "₹6,000 due since 5 Sep" | "You are a defaulter" |
| Neighbourly | Talk about people, by name where we can | "Ravi raised a complaint about the lift" | "Ticket #42 created by user" |
| Calm | Errors explain and offer a way forward | "That UTR has already been used. Check the number in your UPI app." | "Oops! Something went wrong!!" |

### Tone by Context

| Context | Tone | Example |
|---------|------|---------|
| Errors | Calm, specific, fixable | "That code has expired. Request a new one." |
| Money | Precise and neutral | "₹3,000 received from A-101 by UPI (UTR 4321…)." |
| Complaints | Reassuring, shows progress | "Assigned to Ramesh (plumber). You'll be told when it moves." |
| Notices | The committee's own words; our chrome stays neutral | — |
| Empty states | Helpful, points to the first action | "No complaints yet. Raise one with a photo." |
| Sales (landing, proposal) | Confident, concrete, provable | "Residents pay the society directly. Your money never passes through us." |

### Prohibited Terms

| Avoid | Use instead | Why |
|-------|-------------|-----|
| defaulter (to residents) | "dues pending", "overdue" | Shames neighbours. The committee-only list may say "Defaulters" |
| unit, apartment, user | flat, resident | What people actually say |
| ticket | complaint | Helpdesk jargon |
| transaction ID (alone) | "UTR / UPI reference number" | UPI apps label it UTR or UPI Ref No. |
| successfully, simply, just, easy | the result itself | Filler or condescending |
| Oops, Uh-oh, exclamation marks | a plain sentence | Undercuts trust in a money app |
| Please (in errors) | the instruction itself | Shorter and calmer: "Accept the privacy notice to continue." |
| AI-powered, revolutionary, seamless | the concrete benefit | Unprovable, and AI is off during trials |

Terminology: **society**, **flat** (shown "A-101", or "101" with no blocks, always via `flatLabel`), **resident**, **committee**, **treasurer**, **dues**, **maintenance**, **invoice**, **receipt**, **complaint**, **notice**. Write "UPI" in capitals, "WhatsApp" with a capital A, and "Hyderabad" in full.

---

## 5. Imagery Guidelines

### Photography Style

Residents' complaint photos are the only photos inside the product; they're resized and stripped of location before storage.

The landing page uses licensed Unsplash photos (free for commercial use) of apartment blocks, lobbies, repairs and neighbours, listed in `apps/web/components/marketing/photos.ts` and served through `next/image`. Replace them with real Hyderabad societies (with permission) as soon as we have them. No skylines, offices or stock handshakes: the photos should look like a society, not a city or a company.

### Illustrations

None in v1. If added: flat, two-tone teal and marigold, drawn from the courtyard arch.

### Banners

Source: `assets/banners/<campaign>/banners.html` (HTML/CSS, brand fonts and colours), exported to exact-size PNGs with `node assets/banners/export.mjs <campaign>`. Launch set: minimalist, courtyard geometric and bold type, each at 1200×630 (link preview) and 1080×1080 (WhatsApp status, Instagram). The **courtyard** banner is the site's link preview (`app/opengraph-image.png`, `twitter-image.png`). Text stays at least 64px from every edge, with one CTA chip bottom-right.

### Icons

lucide-react, 2px stroke, `size-5` in lists and `size-6` in the bottom nav. Decorative (`aria-hidden`) unless they're the only label. Never emoji as icons.

---

## 6. Design Components

### Buttons

| Type | Style | Use |
|------|-------|-----|
| Primary | Teal fill, white text, at least 44px tall | One per screen: Pay, Submit, Confirm |
| Secondary / outline | Border, teal text | Alternatives: Download, Share |
| Destructive | Red | Reject or Remove, only with a confirmation or reason |
| Pending | Disabled, label "Working…" (`SubmitButton`) | Every server form |

### Spacing Scale

4px base: 4, 8, 12, 16, 24, 32, 48. Page gutters are 16px on phones and 24px from `sm`. Touch targets are at least 44×44px with 8px between them.

### Border Radius

| Token | Value | Use |
|-------|-------|-----|
| `rounded-lg` | 12px | Buttons, inputs |
| `rounded-xl` | about 17px | Cards |
| `rounded-2xl` | about 22px | Printed documents, hero panels |
| `rounded-full` | — | Badges |

---

## 7. Messaging

**Positioning:** Aangan is the society app for apartments and gated communities in Hyderabad whose committees want to be trusted, because every complaint and every rupee is on record and the money goes straight to the society.

**Value proposition:** For apartment committees tired of chasing dues on WhatsApp and defending spreadsheets at meetings, Aangan is a society management app that collects maintenance by UPI, tracks complaints to closure and keeps a ledger nobody can quietly edit. Unlike all-in-one gate apps, it's built around the committee's money and trust, works alongside the gate app a society already has, and never holds its money.

| Key message | Need | Proof point |
|---|---|---|
| Dues without the chasing | Treasurers spend evenings matching payments | UPI link and QR on every invoice, UTR check, one-tap confirm, instant receipt |
| Money you can see | Residents doubt the committee | Double-entry ledger, invoices that can't be edited, collected-vs-outstanding summary |
| Complaints that get fixed | Requests vanish in WhatsApp groups | Photo, category, assignee, status timeline, a notification at every step |
| Your money never passes through us | Fear of an app holding funds | Payments go to the society's own UPI ID ([ADR 0004](adr/0004-payments-direct-upi-then-razorpay-route.md)) |
| Free to try, properly | Committees won't commit unseen | 30-day free trial of the full product |

**Elevator pitches**
- *10 seconds:* "Aangan collects your society's maintenance by UPI and shows every rupee, so nobody has to chase or doubt."
- *30 seconds:* "Committees lose evenings to dues on WhatsApp and Excel. With Aangan, residents pay straight to the society's UPI with a link or QR, the treasurer confirms in one tap and receipts are instant. Complaints are tracked with photos until they're fixed. Your money never passes through us, and the first 30 days are free."

**By audience**

| Audience | Pain | Message | CTA |
|---|---|---|---|
| Treasurer | Matching payments by hand | "Confirm a payment in one tap; receipts write themselves." | See the payments queue |
| Secretary / president | Being doubted at meetings | "Show every rupee and every complaint, on record." | Start the 30-day trial |
| Resident | Not knowing if anything happens | "Pay in your UPI app, and watch your complaint get fixed." | Scan the lobby QR |

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-10-19 | First guide: palette, type, the courtyard-arch logo and `<Logo>`, voice and terminology, messaging. Landing copy aligned with what v1 actually does |
