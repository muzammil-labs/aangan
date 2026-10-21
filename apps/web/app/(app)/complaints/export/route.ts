import { filterComplaints, isOverdue, parseFilter, toCsv } from "@aangan/core";
import { loadComplaints } from "@/lib/complaints";
import { intlTag } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n-server";
import { requireSociety, statusLabel } from "@/lib/society";
import { placeLabel } from "@/lib/complaints";

export const dynamic = "force-dynamic";

const ist = (iso: string | null, tag: string) => (iso ? new Date(iso).toLocaleString(tag, { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");

/** The complaints list as a spreadsheet, with the same search, status filter and "mine / all" view as the page. */
export async function GET(request: Request) {
  const { supabase, user, society, can } = await requireSociety();
  const t = await getT();
  const tag = intlTag(await getLocale());
  if (!society) return new Response(t("complaints.list.joinTitle"), { status: 403 });
  const params = new URL(request.url).searchParams;
  const all = can("tickets.manage") && params.get("view") !== "mine";
  const now = new Date();
  const tickets = await loadComplaints(supabase, { userId: user.id, societyId: society.id, all });
  const { rows } = filterComplaints(tickets, { q: (params.get("q") ?? "").slice(0, 80), filter: parseFilter(params.get("status")), now });

  const csv = toCsv([
    [t("complaints.csv.number"), t("complaints.csv.problem"), t("complaints.detail.factWhere"), t("complaints.detail.factStatus"), t("complaints.detail.factRaised"), t("complaints.detail.factFixBy"), t("complaints.detail.overdue")],
    ...rows.map((r) => [r.number, r.title, placeLabel(t, r), statusLabel(t, r.status), ist(r.created_at, tag), ist(r.sla_due_at, tag), isOverdue(r, now) ? t("complaints.csv.yes") : t("complaints.csv.no")]),
  ]);
  const day = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="complaints-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
