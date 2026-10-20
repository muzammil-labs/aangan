"use server";

import { revalidatePath } from "next/cache";
import { requireSociety } from "@/lib/society";

/** Removes a document from the list (kept in the database for the audit trail). Committee only; the database enforces it too. */
export async function removeDocument(formData: FormData) {
  const { supabase, can } = await requireSociety();
  if (!can("notices.manage")) return;
  await supabase.from("documents").update({ deleted_at: new Date().toISOString() }).eq("id", String(formData.get("id")));
  revalidatePath("/documents");
}
