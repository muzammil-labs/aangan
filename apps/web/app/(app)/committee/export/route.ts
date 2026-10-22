import type { SupabaseClient } from "@supabase/supabase-js";
import { zipStream } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { deflateStream } from "@/lib/export-deflate";
import { allow, limitKey } from "@/lib/rate-limit";
import { EXPORT_TABLES, orderOf, societyExportEntries, type ExportSource } from "@/lib/society-export";

export const dynamic = "force-dynamic";

const PAGE = 1000;
/**
 * More rows than this are refused with a clear message instead of failing part-way. The zip is compressed and streamed, so
 * it no longer has to fit in memory or in a 6 MB buffered response (Netlify documents 20 MB for a streamed one). Measured
 * on 150,000 synthetic ledger rows with random ids (which compress poorly): 13.8 MB zipped, 2.5 s, about 105 MB of memory.
 * Not yet measured on a real society or on Netlify, and the platform's time limit for a streamed response is unconfirmed
 * (its docs disagree), so raise this only after a real large export has completed.
 */
const MAX_ROWS = 150_000;

type Row = Record<string, unknown>;
type Page = { rows: Row[]; count: number | null };

/** One page of one table for this society, in primary-key order so no row is repeated or skipped between pages. */
async function readPage(supabase: SupabaseClient, table: string, select: string, order: readonly string[], societyId: string, from: number): Promise<Page | null> {
  let q = supabase.from(table).select(select, from === 0 ? { count: "exact" } : undefined).eq("society_id", societyId);
  for (const col of order) q = q.order(col);
  const { data, error, count } = await q.range(from, from + PAGE - 1);
  if (error) {
    console.error("[export]", table, error.code, error.message);
    return null;
  }
  return { rows: (data ?? []) as unknown as Row[], count: from === 0 ? count : null };
}

/**
 * The table's rows a page at a time: the first page is already read (it gave the exact row count); the rest are read as the
 * download asks for them, so memory stays at one page. If what was read doesn't match the count taken at the start (rows
 * changing mid-read) this throws, which ends the download as a failure, never as a complete-looking file with rows missing.
 */
async function* pagesOf(supabase: SupabaseClient, table: string, select: string, order: readonly string[], societyId: string, first: Page): AsyncGenerator<Row[]> {
  yield first.rows;
  let read = first.rows.length;
  let last = first.rows.length;
  while (last === PAGE) {
    const next = await readPage(supabase, table, select, order, societyId, read);
    if (next === null) throw new Error(`couldn't read ${table}`);
    yield next.rows;
    read += next.rows.length;
    last = next.rows.length;
  }
  if (first.count !== null && read !== first.count) throw new Error(`row count changed while reading ${table}: expected ${first.count}, read ${read}`);
}

/** Hands an async sequence of byte chunks to the response, one pull at a time; an error ends the download as a failure. */
function webStream(chunks: AsyncGenerator<Uint8Array>): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await chunks.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (e) {
        console.error("[export] stopped part-way:", e instanceof Error ? e.message : e);
        controller.error(e);
      }
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
}

/**
 * "Download everything" (next-steps plan E3): the society's records as a zip of spreadsheets, for the committee
 * members who manage the society or its billing. Read with their own access (row-level security), never the service
 * role; recorded in the audit log (migration 0036); a few downloads an hour at most.
 *
 * The first page of every table is read before anything is sent: it gives the exact row counts (for the README and for the
 * size limit) and surfaces a read error as a normal 500 while one is still possible. The zip is then compressed and
 * streamed, reading the remaining pages as the download proceeds.
 */
export async function GET() {
  const { supabase, user, society, can } = await requireCommittee();
  if (!can("society.manage") && !can("billing.manage")) return new Response("Not allowed", { status: 403 });
  if (!(await allow("society_export", limitKey(user.id), 5, 3600))) return new Response("Too many downloads. Try again in an hour.", { status: 429 });

  const selects = EXPORT_TABLES.map((t) => ("select" in t ? t.select : "*"));
  const heads = await Promise.all(EXPORT_TABLES.map((t, i) => readPage(supabase, t.table, selects[i]!, orderOf(t), society.id, 0)));
  const firsts: Page[] = [];
  for (const head of heads) {
    if (head === null) return new Response("Couldn't build the export. Try again in a minute; if it keeps failing, tell Aangan support.", { status: 500 });
    firsts.push(head);
  }
  // A table that fit on one page is complete now: what was read must match its exact count.
  for (const [i, head] of firsts.entries()) {
    if (head.count !== null && head.rows.length < PAGE && head.rows.length !== head.count) {
      console.error("[export] row count changed while reading", EXPORT_TABLES[i]!.table, "expected", head.count, "read", head.rows.length);
      return new Response("Couldn't build the export. Try again in a minute; if it keeps failing, tell Aangan support.", { status: 500 });
    }
  }
  const counts = firsts.map((h) => h.count ?? h.rows.length);
  if (counts.reduce((a, b) => a + b, 0) > MAX_ROWS) {
    return new Response("This society holds more than the download can carry. Ask Aangan to send the export.", { status: 413 });
  }

  const { error } = await supabase.rpc("record_society_export", { p_society: society.id, p_files: EXPORT_TABLES.length + 1 });
  if (error) {
    console.error("[export] audit entry failed", error.code, error.message);
    return error.code === "42501" ? new Response("Not allowed", { status: 403 }) : new Response("Couldn't record the download. Try again in a minute.", { status: 500 });
  }

  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const sources: ExportSource[] = EXPORT_TABLES.map((t, i) => ({
    file: t.file,
    table: t.table,
    count: counts[i]!,
    pages: pagesOf(supabase, t.table, selects[i]!, orderOf(t), society.id, firsts[i]!),
  }));
  const slug = society.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "society";
  return new Response(webStream(zipStream(societyExportEntries(society.name, day, sources), { deflate: deflateStream })), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="aangan-${slug}-${day}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
