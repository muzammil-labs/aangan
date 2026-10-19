"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

export async function markAllRead() {
  const { supabase } = await requireUser();
  await supabase.rpc("mark_inbox_read", { p_ids: null });
  revalidatePath("/", "layout");
}
