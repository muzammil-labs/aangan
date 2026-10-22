"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createT, effectiveLocale, type MessageKey } from "@/lib/i18n";
import { hashJobToken, isJobToken } from "@/lib/job-links";
import { deliverNotifications } from "@/lib/outbox";
import { PhotoError, removeTicketPhoto, uploadTicketPhoto } from "@/lib/photos";
import { allow, clientAddress, limitKey } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

// Staff act on a job link without logging in. The token in the form is the only credential: it's hashed here and
// checked by job_act() in the database (0019), which runs with the service role and is scoped to that one complaint.

export type JobState = { ok?: boolean; message?: string };

export type JobView =
  | { state: "invalid" | "moved" }
  | { state: "closed"; number: number }
  | {
      state: "ok";
      society_id: string;
      ticket_id: string;
      number: number;
      title: string;
      description: string | null;
      category: string;
      area: "unit" | "common";
      flat: string | null;
      status: "open" | "assigned" | "in_progress" | "resolved";
      eta_at: string | null;
      staff_name: string;
      staff_lang: string;
      before: string[];
      after: string[];
    };

const ERRORS: Record<string, MessageKey> = {
  link_invalid: "job.invalid",
  photo_required: "job.errPhoto",
  too_many: "job.errTooMany",
};
const ETAS = [15, 30, 60, 120];
const REASONS = ["no_camera", "not_visible"];

async function open(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!isJobToken(token)) return null;
  const admin = createAdminClient();
  const hash = hashJobToken(token);
  const { data } = await admin.rpc("job_view", { p_hash: hash });
  const view = (data ?? { state: "invalid" }) as JobView;
  const t = createT(effectiveLocale(view.state === "ok" ? view.staff_lang : "en"));
  return { admin, hash, token, view, t };
}

async function act(formData: FormData, action: string, extra: Record<string, unknown> = {}): Promise<JobState> {
  const ctx = await open(formData);
  if (!ctx) return { message: createT("en")("job.invalid") };
  // A job link is a bearer token: cap how fast one link (and one network) can act on it.
  if (!(await allow("job_link", ctx.hash, 40, 600)) || !(await allow("job_link_ip", limitKey(await clientAddress()), 120, 600))) {
    return { message: ctx.t("job.errTooMany") };
  }
  const { error } = await ctx.admin.rpc("job_act", { p_hash: ctx.hash, p_action: action, ...extra });
  revalidatePath(`/j/${ctx.token}`);
  if (error) {
    const key = Object.keys(ERRORS).find((k) => error.message.includes(k));
    return { message: ctx.t(key ? ERRORS[key]! : "job.errGeneric") };
  }
  // "On my way" and "Done" put a note in the resident's inbox; email it now rather than at the hourly run.
  if (ctx.view.state === "ok") {
    const societyId = ctx.view.society_id;
    after(() => deliverNotifications({ societyId }));
  }
  return { ok: true };
}

export async function onMyWay(_prev: JobState, formData: FormData): Promise<JobState> {
  const eta = Number(formData.get("eta"));
  if (!ETAS.includes(eta)) return { message: createT("en")("job.errGeneric") };
  return act(formData, "on_my_way", { p_eta_min: eta });
}

export async function markDone(_prev: JobState, formData: FormData): Promise<JobState> {
  const reason = String(formData.get("reason") ?? "");
  return act(formData, "done", REASONS.includes(reason) ? { p_reason: reason } : {});
}

export async function addJobPhoto(_prev: JobState, formData: FormData): Promise<JobState> {
  const ctx = await open(formData);
  if (!ctx) return { message: createT("en")("job.invalid") };
  if (ctx.view.state !== "ok") return { message: ctx.t("job.invalid") };
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { message: ctx.t("job.errPhoto") };

  let stored: Awaited<ReturnType<typeof uploadTicketPhoto>>;
  try {
    stored = await uploadTicketPhoto({ societyId: ctx.view.society_id, ticketId: ctx.view.ticket_id, file });
  } catch (e) {
    if (e instanceof PhotoError) return { message: ctx.t("job.errUpload") };
    throw e;
  }
  const { error } = await ctx.admin.rpc("job_act", {
    p_hash: ctx.hash,
    p_action: "photo",
    p_photo_path: stored.path,
    p_bytes: stored.bytes,
    p_width: stored.width,
    p_height: stored.height,
  });
  revalidatePath(`/j/${ctx.token}`);
  if (error) {
    await removeTicketPhoto(stored.path);
    const key = Object.keys(ERRORS).find((k) => error.message.includes(k));
    return { message: ctx.t(key ? ERRORS[key]! : "job.errUpload") };
  }
  return { ok: true };
}
