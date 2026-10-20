// The app's public address lives in ONE variable: APP_URL (e.g. https://aangan.in).
// Every absolute link — login redirects, invite links, QR codes, email links, metadata — is built from it,
// so switching to a custom domain later is a single environment-variable change (docs/runbooks/domain-setup.md).

type Env = Record<string, string | undefined>;

const LOCAL_URL = "http://localhost:3000";

function normalise(url: string): string {
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return withScheme.replace(/\/+$/, "");
}

/**
 * Resolves the public base URL, in order:
 * 1. APP_URL (set this once a domain exists)
 * 2. The host's own address: Netlify's URL (the site's main address) or Vercel's production URL
 * 3. The current deployment URL (Netlify DEPLOY_PRIME_URL, Vercel VERCEL_URL: previews)
 * 4. http://localhost:3000
 *
 * Hosts only fill 2–3 in some places (e.g. build time), so set APP_URL on the host once the address is known.
 */
export function appUrl(env: Env = process.env): string {
  const candidate =
    env.APP_URL ||
    env.NEXT_PUBLIC_APP_URL ||
    env.URL ||
    env.VERCEL_PROJECT_PRODUCTION_URL ||
    env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ||
    env.DEPLOY_PRIME_URL ||
    env.VERCEL_URL;
  return candidate ? normalise(candidate) : LOCAL_URL;
}

/** Absolute URL for a path on this app, e.g. absoluteUrl("/join/abc") → https://aangan.in/join/abc */
export function absoluteUrl(path: string, env: Env = process.env): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${appUrl(env)}${suffix}`;
}

/** Hostname only, e.g. "aangan.in" — used for cookies and email "from" defaults. */
export function appHost(env: Env = process.env): string {
  return new URL(appUrl(env)).host;
}

/**
 * Sender for transactional email. Until a domain is verified in Resend, this falls back to Resend's
 * shared test sender, which can only deliver to the account owner's own address (fine while building).
 */
export function emailFrom(env: Env = process.env): string {
  return env.EMAIL_FROM || "Aangan <onboarding@resend.dev>";
}

/**
 * Where "Start your free trial" goes: WhatsApp (SALES_WHATSAPP, digits with country code, e.g. 919876543210)
 * or email (SALES_EMAIL). Null until one is set; callers then fall back to the login page.
 */
export function salesContact(env: Env = process.env): { href: string; label: string } | null {
  const message = "Hi, I'd like to start a free Aangan trial for our society.";
  const phone = (env.SALES_WHATSAPP ?? "").replace(/\D/g, "");
  if (phone.length >= 10) return { href: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`, label: "WhatsApp us" };
  const email = (env.SALES_EMAIL ?? "").trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { href: `mailto:${email}?subject=${encodeURIComponent("Aangan free trial")}&body=${encodeURIComponent(message)}`, label: email };
  }
  return null;
}

/**
 * The origin to send people to after login, logout and gated pages. When APP_URL is set it wins over the request's own
 * host: behind a CDN the function can see an internal address (Netlify's branch-deploy host, `main--site.netlify.app`),
 * and a redirect there drops the session cookie. Without APP_URL (local development) the request's origin is used.
 */
export function siteOrigin(requestOrigin: string, env: Env = process.env): string {
  return env.APP_URL ? new URL(normalise(env.APP_URL)).origin : requestOrigin;
}
