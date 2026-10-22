import type { SupabaseClient } from "@supabase/supabase-js";
import { formatRupees, statementView } from "@aangan/core";
import { documentLabel } from "@/lib/documents";
import { getMyDues, statementFlat } from "@/lib/dues";
import { dateLabel, monthLabel } from "@/lib/money";

// The facts "Ask Aangan" answers from: the asking resident's own society and their own dues, read with their own
// permissions (RLS), so the helpdesk can never reveal anything the resident couldn't already see in the app.

const clock = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

type Summary = { months: { collected_paise: number; spent_paise: number }[]; balance_paise: number; fund_basis?: "bank" | "since_joining" };

export async function societyFacts(supabase: SupabaseClient, userId: string, society: { id: string; name: string }): Promise<string> {
  const [soc, rules, statements, cats, myTickets, notices, polls, amenities, docs, money] = await Promise.all([
    supabase.from("societies").select("upi_id, upi_payee_name").eq("id", society.id).maybeSingle(),
    supabase.from("billing_rules").select("name, method, amount_paise, due_day").eq("society_id", society.id).eq("active", true),
    getMyDues(supabase, society.id),
    supabase.from("ticket_categories").select("label, sla_hours").order("sort_order"),
    supabase.from("tickets").select("number, title, status, sla_due_at").eq("society_id", society.id).eq("raised_by", userId).neq("status", "closed").order("created_at", { ascending: false }).limit(8),
    supabase.from("notices").select("title, body, created_at").eq("society_id", society.id).is("deleted_at", null).order("created_at", { ascending: false }).limit(6),
    supabase.from("polls").select("question, closes_at").eq("society_id", society.id).is("closed_at", null).gt("closes_at", new Date().toISOString()).limit(5),
    supabase.from("amenities").select("name, description, open_time, close_time, slot_minutes, advance_days").eq("society_id", society.id).eq("active", true),
    supabase.from("documents").select("title, category").eq("society_id", society.id).is("deleted_at", null).order("created_at", { ascending: false }).limit(15),
    supabase.rpc("transparency_summary", { p_society: society.id, p_months: 1 }),
  ]);

  const lines: string[] = [`Society: ${society.name}. Today: ${dateLabel(new Date().toISOString())}.`];
  const upi = soc.data?.upi_id ? ` (UPI ID ${soc.data.upi_id}${soc.data.upi_payee_name ? `, ${soc.data.upi_payee_name}` : ""})` : "";
  lines.push(
    `Paying: open Dues and pay by UPI straight to the society's account${upi}, then enter the 12-digit UTR so the treasurer can confirm it; the receipt then appears under Dues. Aangan never holds residents' money. Cash or cheque is recorded by the committee and confirmed by a second member.`,
  );
  for (const r of rules.data ?? []) {
    const amount = `${formatRupees(Number(r.amount_paise))} ${r.method === "per_sqft" ? "per sq ft" : "per flat"}`;
    lines.push(`Maintenance rule: ${r.name}, ${amount} a month, due on day ${r.due_day} of each month.`);
  }
  if (statements.length) {
    // The same lines the Dues screen shows (statementView), so an answer can't contradict the statement.
    for (const st of statements) {
      const v = statementView(st);
      const owed = v.total_paise > 0 ? `${formatRupees(v.total_paise)} to pay` : v.total_paise < 0 ? `${formatRupees(-v.total_paise)} paid in advance` : "nothing to pay";
      const parts = v.lines.map((l) =>
        l.kind === "arrears" ? `arrears carried over ${formatRupees(l.amount_paise)}`
        : l.kind === "advance" ? `advance in hand −${formatRupees(-l.amount_paise)}`
        : `${l.invoice.number} ${l.invoice.period ? monthLabel(l.invoice.period) : "one-off"} ${formatRupees(l.amount_paise)} left, due ${dateLabel(l.invoice.due_date)}${l.bill.state === "overdue" ? ` (OVERDUE by ${l.bill.days} days)` : ""}`);
      const waiting = st.pending.reduce((a, x) => a + x.amount_paise, 0);
      lines.push(`This resident's flat ${statementFlat(st)}: ${owed}${parts.length ? ` (${parts.join("; ")})` : ""}.${waiting ? ` ${formatRupees(waiting)} sent by UPI is waiting for the treasurer to confirm.` : ""} Payments clear arrears first, then bills oldest first; "Pay" on the Dues screen pays everything at once.`);
    }
  } else {
    lines.push("This resident has no flat linked yet; the committee links flats.");
  }
  lines.push(
    `Complaints: use "Report a problem"; a photo is read by AI to fill in the details. If a common-area problem is already reported, press "This affects me too" instead. Fix-by times: ${(cats.data ?? []).map((c) => `${c.label} ${c.sla_hours} h`).join("; ")}. Complaints past their fix-by time are escalated to the committee automatically.`,
  );
  const now = new Date();
  for (const t of myTickets.data ?? []) {
    const fixing = ["open", "assigned", "in_progress"].includes(t.status);
    const overdue = fixing && t.sla_due_at && new Date(t.sla_due_at) < now;
    const when = !fixing || !t.sla_due_at ? "" : overdue ? `, OVERDUE since ${dateLabel(t.sla_due_at)} (the committee has been alerted)` : `, fix by ${dateLabel(t.sla_due_at)}`;
    lines.push(`This resident's complaint #${t.number} "${t.title}": ${String(t.status).replace("_", " ")}${when}.`);
  }
  for (const n of notices.data ?? []) lines.push(`Notice (${dateLabel(n.created_at)}): ${n.title}. ${String(n.body).replace(/\s+/g, " ").slice(0, 300)}`);
  for (const p of polls.data ?? []) lines.push(`Open poll: "${p.question}", closes ${dateLabel(p.closes_at)}. One vote per flat, secret ballot, on the Polls page.`);
  for (const a of amenities.data ?? []) {
    lines.push(
      `Amenity: ${a.name}, open ${clock(a.open_time)} to ${clock(a.close_time)}, ${a.slot_minutes}-minute slots, bookable up to ${a.advance_days} days ahead on the Amenities page.${a.description ? ` Rules: ${a.description}` : ""}`,
    );
  }
  if (docs.data?.length) lines.push(`Documents (on the Documents page): ${docs.data.map((d) => `${d.title} (${documentLabel(d.category)})`).join("; ")}.`);
  const s = money.data as Summary | null;
  const month = s?.months?.at(-1);
  if (s && month) {
    lines.push(
      `Money this month: collected ${formatRupees(Number(month.collected_paise))}, spent ${formatRupees(Number(month.spent_paise))}. ${s.fund_basis === "bank" ? "Society fund (bank balance)" : "Collected minus spent since joining Aangan (not the bank balance)"}: ${formatRupees(Number(s.balance_paise))}. Details and every approved bill are on the Transparency page.`,
    );
  }
  lines.push("Residents can download their data or delete their account under Your account (the menu under their initials).");
  return lines.join("\n");
}
