# Runbook: adding the custom domain

Do this whenever you're ready. The app works without a domain: it uses the host's URL (for example `aangan.netlify.app`). Everything that depends on the domain reads **one setting, `APP_URL`**, so this is a one-time, ~30-minute job.

Replace `aangan.in` below with your domain.

## 1. Buy the domain (~₹800–1,200/year)
- Any registrar works. **Cloudflare Registrar** sells at cost and its DNS is free and fast.
- If you buy elsewhere, you can still point the domain's nameservers to Cloudflare (free plan) to manage DNS in one place.

## 2. Point the website at the host
1. In the hosting dashboard (Netlify now; see [ADR 0010](../adr/0010-hosting-until-first-society.md)) → Project → **Domains** → add `aangan.in` and `www.aangan.in`.
2. Copy the DNS records it shows (usually an `A` record for `aangan.in` and a `CNAME` for `www`) into your DNS provider.
3. If you use Cloudflare DNS, set those records to **DNS only** (grey cloud) until the host shows the domain as verified.

## 3. Set up email sending (Resend)
1. Resend → **Domains** → Add `aangan.in`.
2. Copy the records Resend shows into DNS:
   - `MX` on `send`
   - `TXT` (SPF) on `send`
   - `TXT` (DKIM) on `resend._domainkey`
3. Add DMARC yourself: `TXT` on `_dmarc` with value `v=DMARC1; p=none; rua=mailto:you@yourmail.com`.
4. Wait until Resend shows **Verified**.

## 4. Check everything with one command
```bash
npm run domain:check -- aangan.in
```
Every line should show ✓. Each ✗ tells you which record to fix.

## 5. Flip the settings (the only "code" step)

| Where | Setting | Value |
|---|---|---|
| Hosting → Environment variables (Production) | `APP_URL` | `https://aangan.in` |
| Hosting → Environment variables (Production) | `EMAIL_FROM` | `Aangan <hello@aangan.in>` |
| Supabase → Authentication → URL Configuration | Site URL | `https://aangan.in` |
| Supabase → Authentication → URL Configuration | Redirect URLs | add `https://aangan.in/**` (keep the old host URL too) |
| Supabase → Authentication → Emails → SMTP | Custom SMTP | Host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key, sender `hello@aangan.in` |
| Google Cloud → APIs & Services → Credentials → your OAuth client | Authorized JavaScript origins | add `https://aangan.in` |
| Google OAuth client | Authorized redirect URIs | unchanged (Supabase's callback URL) |

Then **redeploy** the app (Hosting → Deployments → Redeploy).

## 6. Test
- [ ] `https://aangan.in` loads, and `www` redirects to it.
- [ ] Email-code login: the code email arrives from `hello@aangan.in` and isn't in spam.
- [ ] Google sign-in returns you to `https://aangan.in`.
- [ ] A society invite link and its QR code show `https://aangan.in/...`.

## Undo
Set `APP_URL` back to empty (or the old host URL) and redeploy. The old address keeps working throughout.
