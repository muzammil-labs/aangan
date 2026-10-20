import { filterComplaints, isOverdue, parseFilter, toCsv } from "@aangan/core";
import { loadComplaints } from "@/lib/complaints";
import { STATUS_LABELS, requireSociety } from "@/lib/society";

export const dynamic = "force-dynamic";

const ist = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");

/** The complaints list as a spreadsheet, with the same search, status filter and "mine / all" view as the page. */
export async function GET(request: Request) {
  const { supabase, user, society, can } = await requireSociety();
  if (!society) return new Response("Join your society first", { status: 403 });
  const params = new URL(request.url).searchParams;
  const all = can("tickets.manage") && params.get("view") !== "mine";
  const now = new Date();
  const tickets = await loadComplaints(supabase, { userId: user.id, societyId: society.id, all });
  const { rows } = filterComplaints(tickets, { q: (params.get("q") ?? "").slice(0, 80), filter: parseFilter(params.get("status")), now });

  const csv = toCsv([
    ["Number", "Problem", "Where", "Status", "Raised", "Fix by", "Overdue"],
    ...rows.map((t) => [t.number, t.title, t.place, STATUS_LABELS[t.status] ?? t.status, ist(t.created_at), ist(t.sla_due_at), isOverdue(t, now) ? "Yes" : "No"]),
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
