/**
 * Security headers for every response (docs/specs/security.md). Kept free of Next imports so
 * next.config.ts and the unit tests can both use it.
 *
 * The CSP has no nonces: nonces would force every page to render dynamically, and the landing page
 * and Civic Mode are static. Next's inline bootstrap scripts therefore need 'unsafe-inline'; the rest
 * of the policy still blocks foreign scripts, framing, plugins and form posts to other sites.
 */

/** The Supabase origin the browser talks to (auth, signed photo URLs). Wildcard when not configured yet. */
export function supabaseOrigin(url: string | undefined): string {
  if (!url) return "https://*.supabase.co";
  try {
    return new URL(url).origin;
  } catch {
    return "https://*.supabase.co";
  }
}

export function contentSecurityPolicy({ supabaseUrl, dev }: { supabaseUrl?: string; dev: boolean }): string {
  const supabase = supabaseOrigin(supabaseUrl);
  const supabaseWs = supabase.replace(/^https:/, "wss:");
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    // Civic Mode's map loads Leaflet's stylesheets and marker images from unpkg.
    "style-src": ["'self'", "'unsafe-inline'", "https://unpkg.com"],
    "img-src": ["'self'", "blob:", "data:", supabase, "https://unpkg.com", "https://*.basemaps.cartocdn.com"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", supabase, supabaseWs, "https://nominatim.openstreetmap.org", ...(dev ? ["ws:"] : [])],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // Google sign-in posts to our server action, which redirects through Supabase to Google.
    "form-action": ["'self'", supabase, "https://accounts.google.com"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(opts: { supabaseUrl?: string; dev: boolean }): { key: string; value: string }[] {
  const headers = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(opts) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Camera for complaint photos and location for Civic Mode, only from our own pages.
    { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (!opts.dev) headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" });
  return headers;
}
