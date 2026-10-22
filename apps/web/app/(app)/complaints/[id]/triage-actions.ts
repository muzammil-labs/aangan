"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { looksHazardous, SEVERITIES, triageComplaint, type Severity } from "@aangan/ai";
import { aiPhotoEnabled, takeAiQuota } from "@/lib/complaints";
import { getT } from "@/lib/i18n-server";
import { deliverNotifications } from "@/lib/outbox";
import { requireSociety } from "@/lib/society";

export type TriageState = {
  ok?: boolean;
  message?: string;
  done?: "used" | "dismissed";
  suggestion?: { id: string; severity: Severity; safety: boolean; staffId: string | null; reply: string; reason: string; source: "ai" | "rules" };
};

// Which staff role usually handles each complaint category, for the no-AI suggestion.
const ROLE_FOR: Record<string, string> = {
  plumbing: "plumber",
  water_supply: "plumber",
  civil: "plumber",
  electrical: "electrician",
  lift: "lift_technician",
  housekeeping: "housekeeping",
  pest_control: "housekeeping",
  security: "security",
  parking: "security",
  noise: "security",
  garden: "gardener",
};

/**
 * Suggests urgency, who to send and a first reply for one complaint (committee only). The complaint's title and
 * description and the staff names go to Google's AI; nothing about the resident is sent. Without AI (switched off,
 * allowance used, or no answer) a rules-based suggestion is given instead, so the button always helps.
 */
export async function suggestTriage(_prev: TriageState, formData: FormData): Promise<TriageState> {
  const id = String(formData.get("ticket"));
  const { supabase, society, can } = await requireSociety();
  const t = await getT();
  if (!society || !can("tickets.manage")) return { message: t("triage.errGeneric") };

  const [{ data: ticket }, { data: staffRows }] = await Promise.all([
    supabase.from("tickets").select("id, title, description, category_key, area, priority, status").eq("id", id).maybeSingle(),
    supabase.from("staff").select("id, name, staff_type").eq("society_id", society.id).eq("active", true).order("name"),
  ]);
  if (!ticket || ticket.status === "closed") return { message: t("triage.errGeneric") };
  const staff = (staffRows ?? []).map((s) => ({ id: s.id as string, name: s.name as string, role: (s.staff_type as string | null) ?? null }));
  const text = `${ticket.title} ${ticket.description ?? ""}`;

  let source: "ai" | "rules" = "rules";
  let note: string | undefined;
  let s: { severity: Severity; safety: boolean; staffId: string | null; reply: string; reason: string } | null = null;

  if (process.env.MOCK_AI === "true") {
    s = { severity: "high", safety: false, staffId: staff[0]?.id ?? null, reply: "Thank you for reporting this. We've asked our plumber to take a look today.", reason: "Leak inside a flat" }; // i18n-ok: canned MOCK_AI value for tests
    source = "ai";
  } else if (aiPhotoEnabled()) {
    if (await takeAiQuota(supabase, society.id, "complaint_triage")) {
      s = await triageComplaint({
        complaint: { title: ticket.title, description: ticket.description ?? "", category: ticket.category_key, area: ticket.area },
        staff,
      });
      if (s) source = "ai";
    } else {
      note = t("triage.errAllowance");
    }
  }
  if (!s) {
    const role = ROLE_FOR[ticket.category_key];
    const safety = looksHazardous(text);
    const base = (SEVERITIES as readonly string[]).includes(ticket.priority) ? (ticket.priority as Severity) : "normal";
    s = {
      severity: safety && (base === "low" || base === "normal") ? "high" : base,
      safety,
      staffId: staff.find((x) => x.role === role)?.id ?? null,
      reply: t("triage.rulesReply"),
      reason: "",
    };
  }

  const { data: saved, error } = await supabase.rpc("save_triage", {
    p_ticket: id,
    p_severity: s.severity,
    p_safety: s.safety,
    p_staff: s.staffId,
    p_reply: s.reply,
    p_reason: s.reason,
    p_source: source,
  });
  if (error || !saved) return { message: t("triage.errGeneric") };
  return { ok: true, message: note, suggestion: { id: saved as string, ...s, source } };
}

/** Uses (as suggested, or edited) or dismisses a suggestion. Using it sets the urgency, assigns and replies as the committee member. */
export async function decideTriage(_prev: TriageState, formData: FormData): Promise<TriageState> {
  const id = String(formData.get("suggestion"));
  const ticketId = String(formData.get("ticket"));
  const { supabase, society, can } = await requireSociety();
  const t = await getT();
  if (!society || !can("tickets.manage")) return { message: t("triage.errGeneric") };

  if (formData.get("decision") === "dismiss") {
    const { error } = await supabase.rpc("decide_triage", { p_suggestion: id, p_decision: "dismissed" });
    if (error) return { message: error.message.includes("already_decided") ? t("triage.errDecided") : t("triage.errGeneric") };
    return { ok: true, done: "dismissed" };
  }

  const severity = String(formData.get("severity"));
  const staff = String(formData.get("staff") ?? "") || null;
  const reply = String(formData.get("reply") ?? "").trim().slice(0, 300);
  if (!(SEVERITIES as readonly string[]).includes(severity) || reply.length < 2) return { message: t("triage.errGeneric") };
  const edited =
    severity !== formData.get("orig_severity") || (staff ?? "") !== String(formData.get("orig_staff") ?? "") || reply !== String(formData.get("orig_reply") ?? "").trim();

  const { error } = await supabase.rpc("decide_triage", { p_suggestion: id, p_decision: edited ? "edited" : "accepted", p_severity: severity });
  if (error) return { message: error.message.includes("already_decided") ? t("triage.errDecided") : t("triage.errGeneric") };

  const { data: ticket } = await supabase.from("tickets").select("status, assigned_staff_id").eq("id", ticketId).maybeSingle();
  const assign = staff && ticket && ["open", "assigned"].includes(ticket.status) && ticket.assigned_staff_id !== staff;
  const { error: sendError } = assign
    ? await supabase.rpc("update_ticket", { p_ticket: ticketId, p_status: "assigned", p_staff: staff, p_note: reply })
    : await supabase.rpc("comment_ticket", { p_ticket: ticketId, p_note: reply });
  revalidatePath(`/complaints/${ticketId}`);
  if (sendError) return { message: t("triage.errGeneric") };
  after(() => deliverNotifications({ societyId: society.id }));
  return { ok: true, done: "used" };
}
