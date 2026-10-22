"use server";

import { revalidatePath } from "next/cache";
import { parseFlatImport, parseRupeesToPaise } from "@aangan/core";
import { requireCommittee } from "@/lib/committee";
import { getT } from "@/lib/i18n-server";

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

export type SetupState = { ok?: boolean; message?: string };

/** Signs off every waiting opening balance. The database refuses if the caller imported any of them (0018). */
export async function signOffBalances(): Promise<SetupState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("setup.errNotAllowed") };
  const { error } = await supabase.rpc("sign_off_opening_balances", { p_society: society.id });
  if (error) {
    if (error.message.includes("same_person")) return { message: t("setup.errSamePerson") };
    if (error.message.includes("not_allowed")) return { message: t("setup.errNotAllowed") };
    return { message: t("setup.errSignOff") };
  }
  revalidatePath("/committee");
  revalidatePath("/committee/flats");
  return { ok: true };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;

/** Records where the society started from (bills paid on time, complaint fix times), so a pilot can be measured. */
export async function recordBaseline(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("setup.onlyBilling") };

  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const start = field("period_start");
  const end = field("period_end");
  const invoices = Number(field("invoices"));
  const paid = Number(field("paid"));
  const complaints = field("complaints") === "" ? null : Number(field("complaints"));
  const median = field("median_days") === "" ? null : Number(field("median_days"));
  const source = field("source");

  const span = (Date.parse(end) - Date.parse(start)) / DAY;
  if (!DATE.test(start) || !DATE.test(end) || !(span > 0 && span <= 186)) return { message: t("setup.errPeriod") };
  const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100_000;
  if (!whole(invoices) || !whole(paid) || (complaints !== null && !whole(complaints))) return { message: t("setup.errWhole") };
  if (paid > invoices) return { message: t("setup.errPaid") };
  if (median !== null && !(Number.isFinite(median) && median >= 0 && median <= 365)) return { message: t("setup.errMedian") };
  if (source.length < 3 || source.length > 300) return { message: t("setup.errSource") };

  const { error } = await supabase.rpc("record_baseline", {
    p_society: society.id,
    p_start: start,
    p_end: end,
    p_invoices: invoices,
    p_paid: paid,
    p_complaints: complaints,
    p_median_days: median === null ? null : Math.round(median * 10) / 10,
    p_source: source,
  });
  if (error) {
    if (error.message.includes("not_allowed")) return { message: t("setup.onlyBilling") };
    if (error.message.includes("society_baselines_paid")) return { message: t("setup.errPaid") };
    if (error.message.includes("society_baselines_period")) return { message: t("setup.errPeriod") };
    return { message: t("setup.errSave") };
  }
  revalidatePath("/committee");
  revalidatePath("/committee/baseline");
  return { ok: true };
}

/** Records the money in the society's bank at the start of a day (0040). It counts only after a second member signs it off. */
export async function recordOpeningFund(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("openingFund.errNotAllowed") };

  let paise: number | null = null;
  try {
    paise = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    paise = null;
  }
  if (paise === null || paise < 0) return { message: t("openingFund.errAmount") };
  const asOf = String(formData.get("as_of") ?? "").trim();
  if (!DATE.test(asOf)) return { message: t("openingFund.errDate") };

  const { error } = await supabase.rpc("record_opening_fund", { p_society: society.id, p_amount_paise: paise, p_as_of: asOf });
  if (error) {
    if (error.message.includes("not_allowed")) return { message: t("openingFund.errNotAllowed") };
    if (error.message.includes("bad_amount")) return { message: t("openingFund.errAmount") };
    if (error.message.includes("bad_date")) return { message: t("openingFund.errDate") };
    if (error.message.includes("locked")) return { message: t("openingFund.errLocked") };
    return { message: t("openingFund.errSave") };
  }
  revalidatePath("/committee");
  revalidatePath("/committee/opening-fund");
  return { ok: true };
}

/** A second member confirms the opening fund against the bank statement; after this it can't change (0040). */
export async function signOffOpeningFund(): Promise<SetupState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("openingFund.errNotAllowed") };
  const { error } = await supabase.rpc("sign_off_opening_fund", { p_society: society.id });
  if (error) {
    if (error.message.includes("same_person")) return { message: t("openingFund.errSamePerson") };
    if (error.message.includes("not_allowed")) return { message: t("openingFund.errNotAllowed") };
    if (error.message.includes("nothing_to_sign")) return { message: t("openingFund.errNothing") };
    if (error.message.includes("locked")) return { message: t("openingFund.errLocked") };
    return { message: t("openingFund.errSign") };
  }
  // The report and the Transparency page now start from it.
  revalidatePath("/committee");
  revalidatePath("/committee/opening-fund");
  revalidatePath("/transparency");
  revalidatePath("/reports", "layout");
  return { ok: true };
}

/** Proposes a correction to the signed-off opening fund; a different member approves it before it changes anything (0042). */
export async function proposeOpeningFundChange(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("openingFund.errNotAllowed") };

  let paise: number | null = null;
  try {
    paise = parseRupeesToPaise(String(formData.get("amount") ?? ""));
  } catch {
    paise = null;
  }
  if (paise === null || paise < 0) return { message: t("openingFund.errAmount") };
  const asOf = String(formData.get("as_of") ?? "").trim();
  if (!DATE.test(asOf)) return { message: t("openingFund.errDate") };
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3 || reason.length > 200) return { message: t("openingFund.errReason") };

  const { error } = await supabase.rpc("propose_opening_fund_change", { p_society: society.id, p_amount_paise: paise, p_as_of: asOf, p_reason: reason });
  if (error) {
    if (error.message.includes("not_allowed")) return { message: t("openingFund.errNotAllowed") };
    if (error.message.includes("bad_amount")) return { message: t("openingFund.errAmount") };
    if (error.message.includes("bad_date")) return { message: t("openingFund.errDate") };
    if (error.message.includes("bad_reason")) return { message: t("openingFund.errReason") };
    if (error.message.includes("no_change")) return { message: t("openingFund.errNoChange") };
    if (error.message.includes("not_signed") || error.message.includes("nothing_to_correct")) return { message: t("openingFund.errNotSigned") };
    return { message: t("openingFund.errChange") };
  }
  revalidatePath("/committee/opening-fund");
  return { ok: true };
}

/** Approves or rejects the proposed correction. The database refuses the member who proposed it (0042). */
export async function decideOpeningFundChange(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const { supabase, society, can } = await requireCommittee();
  const t = await getT();
  if (!can("billing.manage")) return { message: t("openingFund.errNotAllowed") };
  const decision = formData.get("decision");
  if (decision !== "approve" && decision !== "reject") return { message: t("openingFund.errDecide") };

  const { error } = await supabase.rpc("decide_opening_fund_change", { p_society: society.id, p_approve: decision === "approve" });
  if (error) {
    if (error.message.includes("same_person")) return { message: t("openingFund.errSamePropose") };
    if (error.message.includes("not_allowed")) return { message: t("openingFund.errNotAllowed") };
    if (error.message.includes("nothing_pending")) return { message: t("openingFund.errNothingPending") };
    return { message: t("openingFund.errDecide") };
  }
  // An approved correction changes the fund the report and the Transparency page start from.
  revalidatePath("/committee");
  revalidatePath("/committee/opening-fund");
  revalidatePath("/transparency");
  revalidatePath("/reports", "layout");
  return { ok: true };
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
  // Phone (for "Send on WhatsApp") and language (of the job link page) are optional; the database checks the phone's shape.
  const phone = String(formData.get("phone") ?? "").replace(/[^\d+ ]/g, "").trim();
  const lang = String(formData.get("preferred_lang") ?? "en");
  await supabase.from("staff").insert({
    society_id: society.id,
    name,
    staff_type: String(formData.get("staff_type") ?? "") || null,
    phone: /^\+?[0-9 ]{8,16}$/.test(phone) ? phone : null,
    preferred_lang: ["en", "te", "hi", "ur"].includes(lang) ? lang : "en",
  });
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
