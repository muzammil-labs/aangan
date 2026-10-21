import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSociety } from "@/lib/society";
import { TicketForm } from "./ticket-form";
import { aiPhotoEnabled } from "@/lib/complaints";
import { flatLabel } from "@aangan/core";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ticket.meta.title") };
}

export default async function NewComplaintPage() {
  const { society, user } = await requireSociety();
  const t = await getT();
  if (!society) return <p className="text-sm text-muted-foreground">{t("ticket.form.joinFirst")}</p>;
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
      <h1 className="text-2xl font-semibold tracking-tight">{t("ticket.form.title")}</h1>
      <TicketForm units={units} aiEnabled={aiPhotoEnabled()} />
    </div>
  );
}
