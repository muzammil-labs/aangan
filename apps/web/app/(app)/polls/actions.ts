"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";

export type PollState = { ok?: boolean; message?: string };

const DAY = 86_400_000;

export async function createPoll(_prev: PollState, formData: FormData): Promise<PollState> {
  const { supabase, user, society, can } = await requireSociety();
  const t = await getT();
  if (!society || !can("notices.manage")) return { message: t("polls.errOnlyCommittee") };

  const question = String(formData.get("question") ?? "").trim();
  const details = String(formData.get("details") ?? "").trim();
  const options = String(formData.get("options") ?? "")
    .split(/\r?\n/)
    .map((o) => o.trim())
    .filter(Boolean);
  const days = Number(formData.get("days"));
  const quorum = Number(formData.get("quorum") ?? 0);

  if (question.length < 5 || question.length > 200) return { message: t("polls.errQuestion") };
  if (details.length > 1000) return { message: t("polls.errDetails") };
  if (options.length < 2 || options.length > 8) return { message: t("polls.errChoiceCount") };
  if (options.some((o) => o.length > 100)) return { message: t("polls.errChoiceLong") };
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return { message: t("polls.errChoiceDupe") };
  if (![1, 3, 7, 14, 30].includes(days)) return { message: t("polls.errDays") };
  if (!(quorum === 0 || (Number.isInteger(quorum) && quorum >= 1 && quorum <= 100))) return { message: t("polls.errQuorum") };

  const { error } = await supabase.from("polls").insert({
    society_id: society.id,
    question,
    details: details || null,
    options,
    closes_at: new Date(Date.now() + days * DAY).toISOString(),
    quorum_percent: quorum || null,
    created_by: user.id,
  });
  if (error) return { message: t("polls.errStart") };
  revalidatePath("/polls");
  return { ok: true };
}

const VOTE_ERRORS = {
  already_voted: "polls.errAlreadyVoted",
  poll_closed: "polls.errPollClosed",
  bad_option: "polls.errBadOption",
  not_allowed: "polls.errNotAllowed",
} as const;

export async function castVote(_prev: PollState, formData: FormData): Promise<PollState> {
  const { supabase } = await requireSociety();
  const t = await getT();
  const option = formData.get("option");
  if (option === null) return { message: t("polls.errPickFirst") };

  const { error } = await supabase.rpc("cast_vote", {
    p_poll: String(formData.get("poll")),
    p_unit: String(formData.get("unit")),
    p_option: Number(option),
  });
  if (error) {
    const key = (Object.keys(VOTE_ERRORS) as (keyof typeof VOTE_ERRORS)[]).find((k) => error.message.includes(k));
    return { message: key ? t(VOTE_ERRORS[key]) : t("polls.errVote") };
  }
  revalidatePath("/polls");
  return { ok: true };
}

export async function closePoll(formData: FormData) {
  const { supabase, can } = await requireSociety();
  if (!can("notices.manage")) return;
  await supabase.rpc("close_poll", { p_poll: String(formData.get("id")) });
  revalidatePath("/polls");
}
