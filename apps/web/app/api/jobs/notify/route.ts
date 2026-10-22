import { timingSafeEqual } from "node:crypto";
import { deliverNotifications } from "@/lib/outbox";

export const dynamic = "force-dynamic";

const authorised = (header: string | null, secret: string) => {
  const given = Buffer.from(header ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
};

/**
 * Hourly delivery (.github/workflows/notify.yml): email and web push for what the outbox holds that can go now,
 * grouped per person, quiet hours respected (migrations 0021, 0028). Needs `Authorization: Bearer $JOBS_SECRET`.
 */
export async function POST(request: Request) {
  const secret = process.env.JOBS_SECRET;
  if (!secret || secret.length < 32) return new Response("Not configured", { status: 503 });
  if (!authorised(request.headers.get("authorization"), secret)) return new Response("Not allowed", { status: 401 });
  const result = await deliverNotifications({ limit: 400 });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
