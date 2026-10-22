import type { Instrumentation } from "next";

// Server errors go to error monitoring when SENTRY_DSN is set (lib/error-report.ts); otherwise this does nothing.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (!process.env.SENTRY_DSN) return;
  const { reportError } = await import("@/lib/error-report");
  const digest = typeof err === "object" && err !== null && "digest" in err ? String(err.digest) : undefined;
  await reportError(err, { source: "server", route: context.routePath || request.path, digest, kind: context.routeType });
};
