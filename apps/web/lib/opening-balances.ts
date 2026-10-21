import type { SupabaseClient } from "@supabase/supabase-js";
import { flatLabel } from "@aangan/core";

export type OpeningBalanceRow = {
  flat: string;
  owner: string | null;
  amountPaise: number; // positive = owed, negative = paid in advance
  asOf: string;
  signedOffAt: string | null;
};

type Raw = {
  amount_paise: number | string;
  as_of: string;
  signed_off_at: string | null;
  unit: { id: string; number: string; block: { name: string } | null } | null;
};

/** Every flat's imported opening balance with its first listed contact, sorted by flat, read with the caller's own permissions. */
export async function loadOpeningBalances(supabase: SupabaseClient, societyId: string): Promise<OpeningBalanceRow[]> {
  const [{ data: balances }, { data: contacts }] = await Promise.all([
    supabase
      .from("opening_balances")
      .select("amount_paise, as_of, signed_off_at, unit:units(id, number, block:blocks(name))")
      .eq("society_id", societyId),
    supabase.from("unit_contacts").select("unit_id, name").eq("society_id", societyId).not("name", "is", null).order("created_at"),
  ]);
  const owners = new Map<string, string>();
  for (const c of (contacts ?? []) as { unit_id: string; name: string }[]) if (!owners.has(c.unit_id)) owners.set(c.unit_id, c.name);

  return ((balances ?? []) as unknown as Raw[])
    .filter((b) => b.unit)
    .map((b) => ({
      flat: flatLabel(b.unit!),
      owner: owners.get(b.unit!.id) ?? null,
      amountPaise: Number(b.amount_paise),
      asOf: b.as_of,
      signedOffAt: b.signed_off_at,
    }))
    .sort((a, b) => a.flat.localeCompare(b.flat, "en", { numeric: true }));
}
