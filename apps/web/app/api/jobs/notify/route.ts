import { timingSafeEqual } from "node:crypto";
import { deliverEmails } from "@/lib/outbox";

export const dynamic = "force-dynamic";

const authorised = (header: string | null, secret: string) => {
  const given = Buffer.from(header ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
};

/**
 * Hourly email delivery (.github/workflows/notify.yml). Sends what the outbox holds that can go now: grouped per
 * person, quiet hours respected (migration 0021). Needs `Authorization: Bearer $JOBS_SECRET`.
 */
export async function POST(request: Request) {
  const secret = process.env.JOBS_SECRET;
  if (!secret || secret.length < 32) return new Response("Not configured", { status: 503 });
  if (!authorised(request.headers.get("authorization"), secret)) return new Response("Not allowed", { status: 401 });
  const result = await deliverEmails({ limit: 400 });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
