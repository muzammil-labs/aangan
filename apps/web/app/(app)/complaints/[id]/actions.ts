"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { emailProfiles, profilesWithPermission } from "@/lib/notify";
import { PhotoError, storeTicketPhoto } from "@/lib/photos";
import { requireSociety } from "@/lib/society";
import { absoluteUrl } from "@aangan/config";
import { createT, effectiveLocale } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { hashJobToken, newJobToken, whatsappLink } from "@/lib/job-links";

const STATUSES = ["assigned", "in_progress", "resolved"];

async function ticketFor(id: string) {
  const ctx = await requireSociety();
  const { data } = await ctx.supabase.from("tickets").select("id, number, title, raised_by, society_id").eq("id", id).maybeSingle();
  return { ...ctx, ticket: data };
}

export async function updateTicket(formData: FormData) {
  const id = String(formData.get("ticket"));
  const status = String(formData.get("status"));
  const staff = String(formData.get("staff") ?? "") || null;
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000) || null;
  const { supabase, user, ticket } = await ticketFor(id);
  if (!ticket || !STATUSES.includes(status)) return;
  const { error } = await supabase.rpc("update_ticket", { p_ticket: id, p_status: status, p_staff: staff, p_note: note });
  if (!error) {
    const photo = formData.get("photo");
    if (status === "resolved" && photo instanceof File && photo.size > 0) {
      try {
        await storeTicketPhoto({ societyId: ticket.society_id, ticketId: id, file: photo, createdBy: user.id, kind: "after" });
      } catch (e) {
        if (!(e instanceof PhotoError)) throw e;
      }
    }
    if (ticket.raised_by !== user.id) {
      const words = status === "resolved" ? "is marked fixed. Please confirm or reopen it" : status === "assigned" ? "has been assigned" : "is being worked on";
      await emailProfiles([ticket.raised_by], `Complaint #${ticket.number} ${words}`, note ?? ticket.title, `/complaints/${id}`);
    }
  }
  revalidatePath(`/complaints/${id}`);
}

export async function commentTicket(formData: FormData) {
  const id = String(formData.get("ticket"));
  const note = String(formData.get("note") ?? "").trim();
  if (!note) return;
  const { supabase, user, ticket, can } = await ticketFor(id);
  if (!ticket) return;
  const { error } = await supabase.rpc("comment_ticket", { p_ticket: id, p_note: note });
  if (!error) {
    const to = can("tickets.manage") ? [ticket.raised_by] : await profilesWithPermission(ticket.society_id, "tickets.manage");
    await emailProfiles(to.filter((p) => p !== user.id), `New reply on complaint #${ticket.number}`, note, `/complaints/${id}`);
  }
  revalidatePath(`/complaints/${id}`);
}

export async function closeTicket(formData: FormData) {
  const id = String(formData.get("ticket"));
  const reopen = formData.get("decision") === "reopen";
  const rating = Number(formData.get("rating") ?? 0) || null;
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000) || null;
  const { supabase, ticket } = await ticketFor(id);
  if (!ticket) return;
  const { error } = await supabase.rpc("close_ticket", { p_ticket: id, p_reopen: reopen, p_rating: reopen ? null : rating, p_note: note });
  if (!error && reopen) {
    const managers = await profilesWithPermission(ticket.society_id, "tickets.manage");
    await emailProfiles(managers, `Complaint #${ticket.number} was reopened`, note ?? ticket.title, `/complaints/${id}`);
  }
  revalidatePath(`/complaints/${id}`);
}

export type ShareState = { ok?: boolean; message?: string; url?: string; whatsapp?: string };

/**
 * A fresh job link for the assigned staff member (0019). The token is shown once, here; only its hash is stored, and
 * any earlier link stops working. The WhatsApp message is in the staff member's language.
 */
export async function createJobLink(_prev: ShareState, formData: FormData): Promise<ShareState> {
  const id = String(formData.get("ticket"));
  const { supabase, society, ticket, can } = await ticketFor(id);
  const t = await getT();
  if (!ticket || !society || !can("tickets.manage")) return { message: t("share.errGeneric") };

  const token = newJobToken();
  const { error } = await supabase.rpc("issue_job_link", { p_ticket: id, p_hash: hashJobToken(token) });
  if (error) {
    if (error.message.includes("staff_required")) return { message: t("share.errNoStaff") };
    if (error.message.includes("ticket_closed")) return { message: t("share.errClosed") };
    return { message: t("share.errGeneric") };
  }
  const { data: row } = await supabase.from("tickets").select("staff:staff(phone, preferred_lang)").eq("id", id).single();
  const staff = (row as unknown as { staff: { phone: string | null; preferred_lang: string } | null } | null)?.staff;
  const url = absoluteUrl(`/j/${token}`);
  const text = createT(effectiveLocale(staff?.preferred_lang))("share.message", { number: ticket.number, society: society.name, title: ticket.title, url });
  revalidatePath(`/complaints/${id}`);
  return { ok: true, url, whatsapp: whatsappLink(staff?.phone, text) };
}

export async function stopJobLink(formData: FormData) {
  const id = String(formData.get("ticket"));
  const { supabase } = await requireSociety();
  await supabase.rpc("revoke_job_link", { p_ticket: id });
  revalidatePath(`/complaints/${id}`);
}

/** "This affects me too": adds the resident's flat to an open common-area complaint. */
export async function supportComplaint(formData: FormData) {
  const { supabase } = await requireSociety();
  const id = String(formData.get("ticket"));
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/complaints");
  const { error } = await supabase.rpc("support_ticket", { p_ticket: id });
  revalidatePath(`/complaints/${id}`);
  redirect(`/complaints/${id}${error ? "" : "?metoo=1"}`);
}
