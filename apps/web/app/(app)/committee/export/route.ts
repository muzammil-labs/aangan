import type { SupabaseClient } from "@supabase/supabase-js";
import { requireCommittee } from "@/lib/committee";
import { allow, limitKey } from "@/lib/rate-limit";
import { buildSocietyExport, EXPORT_TABLES } from "@/lib/society-export";

export const dynamic = "force-dynamic";

const PAGE = 1000;

/** Every row of one table for this society, a page at a time (the API returns at most 1,000 rows per request). */
async function allRows(supabase: SupabaseClient, table: string, select: string, societyId: string): Promise<Record<string, unknown>[] | null> {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(select).eq("society_id", societyId).range(from, from + PAGE - 1);
    if (error) return null;
    out.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < PAGE) return out;
  }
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
  for (const t of EXPORT_TABLES) {
    const rows = await allRows(supabase, t.table, "select" in t ? t.select : "*", society.id);
    if (rows === null) return new Response("Couldn't build the export. Try again.", { status: 500 });
    data[t.table] = rows;
  }
  const { error } = await supabase.rpc("record_society_export", { p_society: society.id, p_files: EXPORT_TABLES.length + 1 });
  if (error) return new Response("Not allowed", { status: 403 });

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
