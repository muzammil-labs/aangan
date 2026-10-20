import type { SupabaseClient } from "@supabase/supabase-js";

// A payment receipt, read with the signed-in person's own client (row-level security decides who may see it).
// Its lines (bills paid + arrears + advance) always add up to the amount received.

export type Receipt = {
  id: string; receipt_number: string; amount_paise: number; advance_paise: number; arrears_paise: number; received_on: string;
  method: "upi" | "cash" | "cheque" | "bank_transfer";
  society: { name: string; address: string | null } | null;
  unit: { number: string; block: { name: string } | null } | null;
  allocations: { amount_paise: number; invoice: { number: string; kind: "maintenance" | "one_off"; period: string | null } | null }[];
  utr: { utr: string } | null;
};

export async function loadReceipt(supabase: SupabaseClient, id: string): Promise<Receipt | null> {
  const { data } = await supabase
    .from("payments")
    .select("id, receipt_number, amount_paise, advance_paise, arrears_paise, received_on, method, society:societies(name, address), unit:units(number, block:blocks(name)), allocations:payment_allocations(amount_paise, invoice:invoices(number, kind, period)), utr:utr_submissions(utr)")
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as Receipt) ?? null;
}
