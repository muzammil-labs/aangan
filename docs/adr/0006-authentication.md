# 0006: WhatsApp reverse OTP login, 2FA for money roles

**Status:** Accepted, 2026-10-19

## Context
Residents in Hyderabad expect phone-number login, and nobody wants another password. SMS OTP costs money per message, needs TRAI DLT registration, and is a target for OTP-pumping fraud. Committee members who can move or record money need stronger protection than residents.

## Decision
- **Supabase Auth** manages identities and sessions (httpOnly cookies through `@supabase/ssr`, rotating refresh tokens).
- **Primary login: WhatsApp "reverse OTP".** The user sends a one-time code to Aangan's WhatsApp number. The webhook verifies that the sender's number matches, and the server issues the session to the browser that started the attempt. Messages users send to a business are free, so login costs nothing and can't be pumped.
- **Backups:** email codes (Resend) and Google sign-in, always available.
- **TOTP 2FA required** for treasurer, president, secretary and facility managers. **Passkey or hardware key required** for platform admins. Sensitive actions (bank-detail changes, large refunds/waivers, role grants, full exports) ask for re-authentication.
- **Membership is separate from login:** joining a society needs committee approval, unless the phone matches the imported flat list.
- **Permissions** come from a role → permission matrix enforced by one `has_permission()` SQL function used in RLS and server code.
- Full design in [specs/auth.md](../specs/auth.md).

## Consequences
- No SMS bill and no DLT dependency for v1. SMS is a paid add-on only if a society insists.
- Login depends on Meta Business verification. Until it's approved, email and Google cover login.
- The reverse-OTP flow is custom code and must be tested thoroughly: nonce binding, expiry, replay and rate limits.

## Update (2026-10-19, after research)
- Meta restricts businesses from sending WhatsApp login-code templates to +91 numbers, and the user-initiated (reverse) flow isn't officially documented. So **email code and Google sign-in are shown as equal choices**, not backups, and WhatsApp login is tested in week 1.
- The iPhone app adds **Sign in with Apple** (App Store guideline 4.8), and account deletion is offered in the app and on the web ([ADR 0009](0009-launch-channels-and-store-rules.md)).
- Supabase's built-in email sender allows only 2 emails an hour, so Resend is the email provider from day 1.

