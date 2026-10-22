import type { SupabaseClient } from "@supabase/supabase-js";
import { requireCommittee } from "@/lib/committee";
import { allow, limitKey } from "@/lib/rate-limit";
import { buildSocietyExport, EXPORT_TABLES, orderOf } from "@/lib/society-export";

export const dynamic = "force-dynamic";

const PAGE = 1000;
/** A society this large needs a bigger export than a serverless response can carry; say so instead of failing at download. */
const MAX_ROWS = 150_000;

/**
 * Every row of one table for this society, a page at a time (the API returns at most 1,000 rows per request), in primary-key
 * order so no row is repeated or skipped between pages. The first page also asks for the exact row count; if what was read
 * doesn't match it (rows changing mid-read), the export fails loudly instead of handing over a file that looks complete.
 */
async function allRows(supabase: SupabaseClient, table: string, select: string, order: readonly string[], societyId: string): Promise<Record<string, unknown>[] | null> {
  const out: Record<string, unknown>[] = [];
  let expected: number | null = null;
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(select, from === 0 ? { count: "exact" } : undefined).eq("society_id", societyId);
    for (const col of order) q = q.order(col);
    const { data, error, count } = await q.range(from, from + PAGE - 1);
    if (error) {
      console.error("[export]", table, error.code, error.message);
      return null;
    }
    if (from === 0) expected = count;
    out.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (out.length > MAX_ROWS) return out;
    if (!data || data.length < PAGE) break;
  }
  if (expected !== null && out.length !== expected) {
    console.error("[export] row count changed while reading", table, "expected", expected, "read", out.length);
    return null;
  }
  return out;
}

/**
 * "Download everything" (next-steps plan E3): the society's records as a zip of spreadsheets, for the committee
 * members who manage the society or its billing. Read with their own access (row-level security), never the service
 * role; recorded in the audit log (migration 0036); a few downloads an hour at most.
 */
export async function GET() {
  const { supabase, user, society, can } = await requireCommittee();
  if (!can("society.manage") && !can("billing.manage")) return new Response("Not allowed", { status: 403 });
  if (!(await allow("society_export", limitKey(user.id), 5, 3600))) return new Response("Too many downloads. Try again in an hour.", { status: 429 });

  const data: Record<string, Record<string, unknown>[]> = {};
  let total = 0;
  for (const t of EXPORT_TABLES) {
    const rows = await allRows(supabase, t.table, "select" in t ? t.select : "*", orderOf(t), society.id);
    if (rows === null) return new Response("Couldn't build the export. Try again in a minute; if it keeps failing, tell Aangan support.", { status: 500 });
    total += rows.length;
    if (total > MAX_ROWS) return new Response("This society holds more than the one-file export can carry. Ask Aangan to send the export.", { status: 413 });
    data[t.table] = rows;
  }
  const { error } = await supabase.rpc("record_society_export", { p_society: society.id, p_files: EXPORT_TABLES.length + 1 });
  if (error) {
    console.error("[export] audit entry failed", error.code, error.message);
    return error.code === "42501" ? new Response("Not allowed", { status: 403 }) : new Response("Couldn't record the download. Try again in a minute.", { status: 500 });
  }

  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const zip = buildSocietyExport(society.name, day, data);
  const slug = society.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "society";
  return new Response(zip as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="aangan-${slug}-${day}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
