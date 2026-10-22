import { jobAccess } from "@/lib/job-auth";
import { sendEmail } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Nightly money check (.github/workflows/money-check.yml, migration 0033): asks the database whether the books still
 * add up. Answers 200 `{ problems: 0 }` when they do. When they don't it emails the platform admins and answers 500,
 * so the workflow run fails and GitHub tells the owner too. Never includes names or amounts in the email, only counts
 * and the kinds of problem. Needs `Authorization: Bearer $JOBS_SECRET`.
 */
export async function POST(request: Request) {
  const access = jobAccess(request);
  if (access === "not_configured") return new Response("Not configured", { status: 503 });
  if (access === "denied") return new Response("Not allowed", { status: 401 });

  const { data, error } = await createAdminClient().rpc("money_invariants");
  if (error) {
    console.error("[money-check]", error.message);
    return Response.json({ error: "check_failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  const found = (data ?? []) as { society_id: string; problem: string }[];
  if (found.length === 0) return Response.json({ problems: 0 }, { headers: { "Cache-Control": "no-store" } });

  const kinds: Record<string, number> = {};
  for (const f of found) kinds[f.problem] = (kinds[f.problem] ?? 0) + 1;
  const societies = new Set(found.map((f) => f.society_id)).size;
  const text = [
    `The nightly money check found ${found.length} problem(s) in ${societies} society(ies):`,
    ...Object.entries(kinds).map(([k, n]) => `- ${k}: ${n}`),
    "",
    "Run `select * from public.money_invariants()` as the service role to see which rows. Nothing has been changed.",
  ].join("\n");
  const admins = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  for (const to of admins) await sendEmail(to, "Aangan: the books don't add up", text);
  return Response.json({ problems: found.length, kinds }, { status: 500, headers: { "Cache-Control": "no-store" } });
}
