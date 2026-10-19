"use server";

import { revalidatePath } from "next/cache";
import { parseFlatImport } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";

export async function decideMembership(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("members.approve")) return;
  await supabase.rpc("decide_membership", {
    p_membership: String(formData.get("membership")),
    p_approve: formData.get("decision") === "approve",
  });
  revalidatePath("/committee");
}

export async function regenerateInvite() {
  const { supabase, society, can } = await requireCommittee();
  if (!can("society.manage")) return;
  await supabase.rpc("regenerate_invite", { p_society: society.id });
  revalidatePath("/committee");
}

export async function signOffBalances() {
  const { supabase, society, can } = await requireCommittee();
  if (!can("billing.manage")) return;
  await supabase.rpc("sign_off_opening_balances", { p_society: society.id });
  revalidatePath("/committee");
}

const ROLES = ["secretary", "treasurer", "committee_member", "facility_manager", "auditor", "president"];

export async function addRole(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  const role = String(formData.get("role"));
  if (!can("roles.manage") || !ROLES.includes(role)) return;
  await supabase.from("membership_roles").insert({ membership_id: String(formData.get("membership")), role });
  revalidatePath("/committee/members");
}

export async function removeRole(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("roles.manage")) return;
  const membership = String(formData.get("membership"));
  const role = String(formData.get("role"));
  // Don't let the last president remove their own president role by accident.
  if (role === "president" && formData.get("self") === "1") return;
  await supabase.from("membership_roles").delete().eq("membership_id", membership).eq("role", role);
  revalidatePath("/committee/members");
}

export async function addStaff(formData: FormData) {
  const { supabase, society, can } = await requireCommittee();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!can("tickets.manage") || !name) return;
  await supabase.from("staff").insert({ society_id: society.id, name, staff_type: String(formData.get("staff_type") ?? "") || null });
  revalidatePath("/committee/staff");
}

export async function toggleStaff(formData: FormData) {
  const { supabase, can } = await requireCommittee();
  if (!can("tickets.manage")) return;
  await supabase.from("staff").update({ active: formData.get("active") === "1" }).eq("id", String(formData.get("id")));
  revalidatePath("/committee/staff");
}

export type ImportState = {
  status: "idle" | "invalid" | "done" | "error";
  errors?: { line: number; message: string }[];
  warnings?: { line: number; message: string }[];
  summary?: Record<string, number>;
  message?: string;
};

export async function importFlats(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const { supabase, society, can } = await requireCommittee();
  if (!can("society.manage")) return { status: "error", message: "Only the president or secretary can import flats." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "Choose a CSV file first." };
  if (file.size > 2_000_000) return { status: "error", message: "That file is too big (2 MB max)." };
  if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
    return { status: "error", message: "Save the spreadsheet as CSV (Excel: File → Save As → CSV UTF-8) and upload that." };
  }

  const parsed = parseFlatImport(await file.text());
  if (parsed.errors.length) return { status: "invalid", errors: parsed.errors.slice(0, 50), warnings: parsed.warnings };

  const { data, error } = await supabase.rpc("import_units", { p_society: society.id, p_rows: parsed.rows });
  if (error) return { status: "error", message: "The import didn't save. Nothing was changed. Try again." };
  revalidatePath("/committee");
  revalidatePath("/committee/flats");
  return { status: "done", summary: data as Record<string, number>, warnings: parsed.warnings };
}
