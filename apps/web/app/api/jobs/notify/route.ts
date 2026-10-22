import { jobAccess } from "@/lib/job-auth";
import { deliverNotifications } from "@/lib/outbox";

export const dynamic = "force-dynamic";

/**
 * Hourly delivery (.github/workflows/notify.yml): email and web push for what the outbox holds that can go now,
 * grouped per person, quiet hours respected (migrations 0021, 0028). Needs `Authorization: Bearer $JOBS_SECRET`.
 */
export async function POST(request: Request) {
  const access = jobAccess(request);
  if (access === "not_configured") return new Response("Not configured", { status: 503 });
  if (access === "denied") return new Response("Not allowed", { status: 401 });
  const result = await deliverNotifications({ limit: 400 });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
