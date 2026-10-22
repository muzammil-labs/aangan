// Error monitoring without an SDK (remaining-work T2). Errors are sent to Sentry's HTTP envelope endpoint when
// SENTRY_DSN is set, and nowhere otherwise. Nothing personal leaves the server: no request bodies, headers, cookies,
// query strings, user ids or IP addresses, and emails, phone numbers and UTR-like numbers are blanked in messages.
// Browser errors arrive through our own /api/report-error (so the Content-Security-Policy needs no change).

export type Dsn = { key: string; host: string; projectId: string };

/** Parses `https://<key>@<host>/<projectId>`; null if it isn't one (so a typo switches reporting off, not the app). */
export function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace(/^\/+/, "");
    if (u.protocol !== "https:" || !u.username || !/^\d+$/.test(projectId)) return null;
    return { key: u.username, host: u.host, projectId };
  } catch {
    return null;
  }
}

/** Blanks what must not leave: emails, long digit runs (phones, UTRs, accounts), and any query string in a path. */
export function scrub(text: string): string {
  return text
    .replace(/[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[number]")
    .replace(/(\/[^\s?]*)\?[^\s]*/g, "$1")
    .slice(0, 500);
}

export type ReportContext = { source: "server" | "browser"; route?: string; digest?: string; kind?: string };

/** The Sentry envelope for one error: three newline-separated JSON documents. */
export function buildEnvelope(dsn: Dsn, error: unknown, ctx: ReportContext, now = new Date()): string {
  const name = error instanceof Error ? error.name : "Error";
  const message = scrub(error instanceof Error ? error.message : String(error));
  const eventId = crypto.randomUUID().replace(/-/g, "");
  const event = {
    event_id: eventId,
    timestamp: now.getTime() / 1000,
    platform: "javascript",
    level: "error",
    environment: process.env.SENTRY_ENVIRONMENT || (process.env.NODE_ENV === "production" ? "production" : "development"),
    exception: { values: [{ type: scrub(name).slice(0, 80), value: message }] },
    tags: { source: ctx.source, ...(ctx.route ? { route: scrub(ctx.route).slice(0, 120) } : {}), ...(ctx.digest ? { digest: ctx.digest.slice(0, 40) } : {}), ...(ctx.kind ? { kind: ctx.kind.slice(0, 40) } : {}) },
  };
  return [JSON.stringify({ event_id: eventId, sent_at: now.toISOString() }), JSON.stringify({ type: "event" }), JSON.stringify(event)].join("\n");
}

/** Sends one error. Does nothing without a valid SENTRY_DSN. Never throws, never waits more than 3 seconds. */
export async function reportError(error: unknown, ctx: ReportContext): Promise<boolean> {
  const dsn = parseDsn(process.env.SENTRY_DSN);
  if (!dsn) return false;
  try {
    const res = await fetch(`https://${dsn.host}/api/${dsn.projectId}/envelope/?sentry_version=7&sentry_key=${encodeURIComponent(dsn.key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope" },
      body: buildEnvelope(dsn, error, ctx),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
