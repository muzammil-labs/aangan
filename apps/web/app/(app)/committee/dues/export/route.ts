import { toCsv } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";

export const dynamic = "force-dynamic";

type Defaulter = { flat: string; balance_paise: number; open_invoices: number; oldest_due: string | null; days_overdue: number };

/** Flats with money due, as a spreadsheet for the treasurer. Needs billing or payment permission (checked again by the database). */
export async function GET() {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage") && !can("payments.confirm")) return new Response("Not allowed", { status: 403 });
  const { data, error } = await supabase.rpc("defaulters", { p_society: society.id });
  if (error) return new Response("Couldn't build the export", { status: 500 });

  const rows = (data ?? []) as Defaulter[];
  const csv = toCsv([
    ["Flat", "Amount due (INR)", "Unpaid invoices", "Oldest due date", "Days overdue"],
    ...rows.map((d) => [d.flat, (Number(d.balance_paise) / 100).toFixed(2), d.open_invoices, d.oldest_due, d.days_overdue]),
  ]);
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="dues-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
