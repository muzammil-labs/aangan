import { timingSafeEqual } from "node:crypto";

// The door for scheduled jobs (api/jobs/*): they are called by GitHub Actions with `Authorization: Bearer $JOBS_SECRET`.
// Off until a secret of 32+ characters is set; compares in constant time.

export function jobAccess(request: Request): "ok" | "not_configured" | "denied" {
  const secret = process.env.JOBS_SECRET;
  if (!secret || secret.length < 32) return "not_configured";
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want) ? "ok" : "denied";
}
