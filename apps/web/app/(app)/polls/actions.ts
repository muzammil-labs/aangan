"use server";

import { revalidatePath } from "next/cache";
import { requireSociety } from "@/lib/society";

export type PollState = { ok?: boolean; message?: string };

const DAY = 86_400_000;

export async function createPoll(_prev: PollState, formData: FormData): Promise<PollState> {
  const { supabase, user, society, can } = await requireSociety();
  if (!society || !can("notices.manage")) return { message: "Only the committee can start a poll." };

  const question = String(formData.get("question") ?? "").trim();
  const details = String(formData.get("details") ?? "").trim();
  const options = String(formData.get("options") ?? "")
    .split(/\r?\n/)
    .map((o) => o.trim())
    .filter(Boolean);
  const days = Number(formData.get("days"));
  const quorum = Number(formData.get("quorum") ?? 0);

  if (question.length < 5 || question.length > 200) return { message: "Write the question (5–200 characters)." };
  if (details.length > 1000) return { message: "Keep the details under 1,000 characters." };
  if (options.length < 2 || options.length > 8) return { message: "Give between 2 and 8 choices, one per line." };
  if (options.some((o) => o.length > 100)) return { message: "Keep each choice under 100 characters." };
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return { message: "Each choice should be different." };
  if (![1, 3, 7, 14, 30].includes(days)) return { message: "Choose how long the poll stays open." };
  if (!(quorum === 0 || (Number.isInteger(quorum) && quorum >= 1 && quorum <= 100))) return { message: "Choose a quorum between 1% and 100%, or none." };

  const { error } = await supabase.from("polls").insert({
    society_id: society.id,
    question,
    details: details || null,
    options,
    closes_at: new Date(Date.now() + days * DAY).toISOString(),
    quorum_percent: quorum || null,
    created_by: user.id,
  });
  if (error) return { message: "Couldn't start the poll. Try again." };
  revalidatePath("/polls");
  return { ok: true };
}

const VOTE_ERRORS: Record<string, string> = {
  already_voted: "Your flat has already voted.",
  poll_closed: "This poll has closed.",
  bad_option: "Pick one of the choices.",
  not_allowed: "Only members of the flat can vote for it.",
};

export async function castVote(_prev: PollState, formData: FormData): Promise<PollState> {
  const { supabase } = await requireSociety();
  const option = formData.get("option");
  if (option === null) return { message: "Pick a choice first." };

  const { error } = await supabase.rpc("cast_vote", {
    p_poll: String(formData.get("poll")),
    p_unit: String(formData.get("unit")),
    p_option: Number(option),
  });
  if (error) {
    const key = Object.keys(VOTE_ERRORS).find((k) => error.message.includes(k));
    return { message: key ? VOTE_ERRORS[key] : "Couldn't record your vote. Try again." };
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
