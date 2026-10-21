import { toCsv } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { loadOpeningBalances } from "@/lib/opening-balances";

export const dynamic = "force-dynamic";

/** Every flat's opening balance as a spreadsheet, for the treasurer to tick against their register before sign-off. */
export async function GET() {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage")) return new Response("Not allowed", { status: 403 });

  const rows = await loadOpeningBalances(supabase, society.id);
  const csv = toCsv([
    ["Flat", "Owner", "Opening balance (INR, minus = paid in advance)", "As of", "Signed off"],
    ...rows.map((b) => [b.flat, b.owner, (b.amountPaise / 100).toFixed(2), b.asOf, b.signedOffAt ? b.signedOffAt.slice(0, 10) : "no"]),
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="opening-balances.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
