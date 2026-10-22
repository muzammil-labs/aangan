// Tells the server about an error the browser caught, so it can reach error monitoring (api/report-error).
// Fire and forget; errors that already have a server-side digest were reported by the server and are skipped.

export function reportBrowserError(error: Error & { digest?: string }) {
  if (error.digest) return;
  try {
    const body = JSON.stringify({ message: error.message, path: window.location.pathname });
    if (!navigator.sendBeacon?.("/api/report-error", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/report-error", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
    }
  } catch {
    // Reporting must never break the error page.
  }
}
