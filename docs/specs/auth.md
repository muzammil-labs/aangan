# Authentication and permissions spec

Part of the [Aangan plan](../product-plan.md). Threats and controls are in [security.md](security.md). The decision is recorded in [ADR 0006](../adr/0006-authentication.md).

## Summary

- **Residents and staff log in with their phone through WhatsApp.** No password and no SMS cost (the "reverse OTP", section 2). Email codes and Google sign-in sit beside it as **equal choices** (section 11); iPhone also gets Sign in with Apple.
- **Anyone who can touch money has to use two-factor login:** treasurer, president, secretary and platform admins, using an authenticator app (TOTP) now and passkeys later. Sensitive actions also ask them to re-authenticate.
- **Sessions are httpOnly cookies** managed by Supabase Auth through `@supabase/ssr`. Tokens rotate, and residents can log out other devices.
- **Being logged in doesn't mean being inside a society.** Membership is separate and needs committee approval (or a match with the imported flat list).
- **One permission model**, a role → permission matrix enforced in Postgres (RLS) and server code through `has_permission()`.

## 1. Login methods

| Who | Primary | Backup | Second factor | When |
|---|---|---|---|---|
| Residents (owners, tenants, family 18+, **caretakers**), including **NRI owners with international numbers** | WhatsApp reverse OTP, email code or Google (**equal choices** on the login screen) | Sign in with Apple (iPhone app) | None (optional TOTP) | v1 |
| Committee: president, secretary, treasurer | WhatsApp reverse OTP or email code | Google | **TOTP required** | v1 |
| Committee members (no money role), facility manager | WhatsApp reverse OTP or email code | Google | Optional; required for facility managers who manage staff | v1 |
| Society staff (plumber, electrician, housekeeping) | WhatsApp reverse OTP on their own phone | Committee re-sends the invite | None | v1 |
| Guards on a shared gate tablet | Registered **gate device** + personal 4-digit PIN | Facility manager resets the PIN | Device binding is the second factor | Gate module |
| External vendors (lift AMC, pest control) | **Signed link** per work order, no account | — | Link expiry | v1.1 |
| Platform admins (Aangan staff) | Email + password | — | **Passkey/hardware key required** | v1 |
| Everyone, later | **Passkeys** | — | — | Month 3+ |

**Accessibility rule (WCAG 2.2 "accessible authentication"):** pasting into code fields always works, the code field uses `autocomplete="one-time-code"`, and password managers and passkeys are supported. Login never depends on retyping something from memory.

## 2. WhatsApp reverse OTP

The user proves they own the number by sending us a message from it. Messages users send to a business are free, and so is our reply inside the 24-hour window, so login costs nothing.

1. The user enters their phone number and taps **Log in with WhatsApp**.
2. The server creates a login attempt: a random 6-character code, the phone's hash, a nonce bound to the browser session, a 5-minute expiry, and status `pending`.
3. The app opens `https://wa.me/<Aangan number>?text=AANGAN-LOGIN <code>` (or shows a QR code on desktop).
4. The user taps Send in WhatsApp.
5. The WhatsApp webhook (signature verified) receives the message. The **sender's number** comes from WhatsApp, not from anything the user typed. If it matches the attempt's phone and the code is valid and unused, the attempt becomes `verified`. A free reply confirms "You're logged in to Aangan. If this wasn't you, reply STOP."
6. The waiting app (polling every 2 s, or Supabase Realtime) sees `verified`. The server then creates the Supabase session through the admin API and sets the session cookies. The nonce ensures only the browser that started the attempt gets the session.
7. Codes are single-use. 5 bad attempts burn the code, and the rate limits in [security.md](security.md) apply.

**Why this design, and its risk:**
- Meta restricts businesses from sending WhatsApp login-code templates to Indian (+91) numbers, so codes we *send* over WhatsApp aren't dependable. Reverse OTP avoids that because the user sends the message.
- Meta doesn't document it as an official login method, so it's tested in week 1, and email and Google sign-in are offered as equal choices from day 1, not hidden backups.
- International numbers work the same way, because WhatsApp is global.

**Fallbacks:**
- **WhatsApp not available, or Meta verification still pending:** use an email code (Supabase email OTP through Resend) or Google sign-in.
- **SMS:** only if a society insists. It's a paid add-on through MSG91 and needs TRAI DLT registration.

## 3. Sessions

| Setting | Value |
|---|---|
| Storage | httpOnly, `Secure`, `SameSite=Lax` cookies (`Lax` because OAuth redirects break under `Strict`); nothing in `localStorage` |
| Access token lifetime | 1 hour, refreshed silently |
| Refresh tokens | Rotate on every use; reuse of an old token revokes the whole session (Supabase reuse detection) |
| Idle timeout | Residents 90 days; committee and FM 12 hours; platform admins 1 hour |
| Devices page | "Where you're logged in", with "Log out other devices" |
| Forced logout | Phone number change, membership removal, role downgrade, or a suspected takeover (platform admin) |
| Mobile app (Capacitor) | Same cookies, kept in the native secure store |

## 4. Re-authentication for sensitive actions

These actions ask for a fresh TOTP code (or passkey), even when the user is already logged in:
- Changing the society's bank details or UPI ID (this also needs a second approver and a 24-hour cooling-off period).
- Approving a refund, waiver or offline-payment entry above ₹10,000.
- Granting or removing a committee or FM role.
- Exporting all residents' data.
- Platform admin "act as" support access.

## 5. Account recovery

| Situation | Recovery |
|---|---|
| New phone, same number | Log in again with WhatsApp; old sessions stay valid until they expire |
| **Changed phone number** | Log in with email or Google, request a number change; the committee approves it (identity is checked in person or by a known contact). All sessions are logged out |
| Lost authenticator (committee) | Use one of 10 backup codes issued at enrolment. Otherwise a platform admin resets 2FA after a video call plus confirmation from another committee member, which is audited |
| Resident leaves the society | Membership ends; the account stays for other societies or flats; dues history remains with the flat |

## 6. Society membership

```
auth user (Supabase)
  └─ profile (name, phone, email, language)
       └─ memberships (one per society + flat + relation)
            ├─ society_id, unit_id?, relation: owner | tenant | family | caretaker
            ├─ role(s): resident | committee_member | president | secretary | treasurer | facility_manager | staff | guard | auditor
            └─ status: pending → active → left
```

- One person can have several memberships: two flats, owner of one and tenant in another, or committee in one society. The app has an **active society/flat switcher**.
- RLS checks membership live through `has_permission(society_id, perm)`, a `SECURITY DEFINER` SQL function with indexes. Permissions aren't baked into the token, so a role change takes effect immediately.

**Joining a society:**
1. The committee shares the society's invite QR code or link (it contains a society code, not a secret).
2. The resident logs in, picks their tower and flat, and chooses owner, tenant or family.
3. **Auto-approve** if the phone matches the number imported against that flat. **Otherwise** the request appears on the committee's approval screen with the flat and the name. Pending users see only a "waiting for approval" screen.
4. Once approved, the user gets the society notice and consent screen ([security.md §4](security.md)), then the home screen.

**Tenants:**
- The owner or committee can set a tenancy end date, and the membership ends automatically.
- By default, tenants see dues but only owners pay. This is a society setting.

## 7. Roles and permissions

✓ = allowed · own = only for their own flat/tickets · — = not allowed

| Permission | Resident | Treasurer | President / Secretary | Committee member | Facility manager | Staff | Guard | Auditor | Platform admin |
|---|---|---|---|---|---|---|---|---|---|
| View notices, polls, documents | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | via "act as" |
| Vote in polls | ✓ (owner, if one-vote-per-flat) | ✓ | ✓ | ✓ | — | — | — | — | — |
| Raise complaint | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — |
| View complaints | own | ✓ | ✓ | ✓ | ✓ | assigned | — | ✓ | via "act as" |
| Assign / close complaints | — | — | ✓ | ✓ | ✓ | close assigned | — | — | — |
| View dues and receipts | own | ✓ | ✓ | summary | — | — | — | ✓ | via "act as" |
| Submit UTR / pay | own | ✓ | ✓ | ✓ | — | — | — | — | — |
| Confirm payments, enter offline payments | — | ✓ (maker) | ✓ (checker) | — | — | — | — | — | — |
| Create invoices, billing rules, late fees | — | ✓ | ✓ | — | — | — | — | — | — |
| Approve refunds and waivers | — | request | approve | — | — | — | — | — | — |
| Change bank details or UPI ID | — | request | approve (2 people) | — | — | — | — | — | — |
| Record expenses | — | ✓ | ✓ | — | ✓ (request) | — | — | ✓ (view) | — |
| Post notices and polls | — | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| Approve members, manage roles | — | — | ✓ | — | — | — | — | — | support only |
| Manage staff and assignments | — | — | ✓ | — | ✓ | — | — | — | — |
| Society settings and plan | — | — | ✓ | — | — | — | — | — | ✓ |
| Export society data | — | ✓ | ✓ | — | — | — | — | ✓ | on request |
| Gate actions (log visitor, call resident) | approve own visitors | — | — | — | ✓ | — | ✓ | — | — |
| View the audit log | — | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ |

Notes:
- **Maker-checker:** the same person can never both request and approve a money action.
- Phone numbers are masked for staff, guards and other residents unless the resident opts into the directory.
- Platform admins have no standing access to society data. "Act as" is time-limited (30 minutes), read-only by default, needs a written reason, and appears in that society's audit log.

## 8. Devices and links without accounts

- **Gate tablets (gate module):**
  - The facility manager registers a tablet by scanning a one-time QR code from their own logged-in phone.
  - The device gets a long-lived, revocable device token tied to one society and gate.
  - Guards pick their name and enter a PIN.
  - The tablet can't see the directory, only flat numbers and masked contacts.
- **Vendor work-order links:**
  - Each link is HMAC-signed, tied to a single work order and expires after 7 days.
  - Through it a vendor can update status and add photos, nothing else.
  - The link is revoked as soon as the ticket closes.

## 9. Abuse protection

- Cloudflare Turnstile on the login and join pages (invisible for most people).
- The rate limits in [security.md](security.md). The login page response is the same whether or not a phone number already has an account, to prevent number enumeration.
- New-device login alerts for committee and FM accounts ("New login to Aangan from Chrome on Android, Hyderabad").

## 10. What ships when

| v1 | v1.1 | Later |
|---|---|---|
| WhatsApp reverse OTP, email code, Google sign-in, TOTP for money roles, sessions and the devices page, membership + approval flow, permission matrix in RLS, Turnstile, rate limits, recovery flows | Vendor signed links, new-device alerts, backup codes UI | Passkeys for everyone, gate-device login (with the gate module), SMS add-on for societies that ask |

## 11. Additions from research (2026-10-19)

| Topic | Rule |
|---|---|
| Login choices | WhatsApp, email code and Google are shown side by side; none is hidden as a backup |
| Sign in with Apple | Required in the iPhone app wherever Google sign-in is offered (App Store guideline 4.8); Supabase Auth supports it natively |
| Account deletion | **In the app** (Profile → Delete account) **and on the web** at `/account/delete` (Apple 5.1.1(v); Google Play account-deletion policy). Deletion removes personal data; money records stay with the flat as the law requires, and the Data safety form and privacy policy say so |
| International numbers | Any country code accepted; reminders and quiet hours follow the person's time zone |
| Caretaker role | A relative or agent managing a flat for an NRI owner: can see dues, pay, raise complaints and approve visitors; can't vote or change ownership details; added by the owner or committee, with an end date |
| Joint owners | Several owners per flat; one is the **billing contact**; voting follows the society's bye-laws (one vote per flat by default) |
| Terms acceptance | Each person's acceptance of the Terms and privacy notice is stored with the version and time (`terms_acceptances`), and re-asked when the version changes |
| Email delivery | Login and receipt emails go through Resend (custom SMTP), because Supabase's built-in sender allows only 2 emails an hour |
