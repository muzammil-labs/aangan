import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSociety } from "@/lib/society";
import { TicketForm } from "./ticket-form";
import { aiPhotoEnabled } from "@/lib/complaints";
import { flatLabel } from "@aangan/core";

export const metadata: Metadata = { title: "Report a problem" };

export default async function NewComplaintPage() {
  const { society, user } = await requireSociety();
  if (!society) return <p className="text-sm text-muted-foreground">Join your society first.</p>;
  // Flats this person belongs to (unit ids, not membership ids).
  const { data } = await createAdminClient()
    .from("memberships")
    .select("unit:units(id, number, block:blocks(name))")
    .eq("profile_id", user.id)
    .eq("society_id", society.id)
    .eq("status", "active")
    .not("unit_id", "is", null);
  const units = (data ?? [])
    .map((m) => m.unit as unknown as { id: string; number: string; block: { name: string } | null } | null)
    .filter(Boolean)
    .map((u) => ({ id: u!.id, label: flatLabel(u) }));

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Report a problem</h1>
      <TicketForm units={units} aiEnabled={aiPhotoEnabled()} />
    </div>
  );
}
