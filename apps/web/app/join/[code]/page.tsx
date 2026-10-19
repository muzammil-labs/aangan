import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/auth";
import { INVITE_RE } from "@/lib/join-redirect";
import { requestJoin } from "./actions";
import { Logo } from "@/components/app/logo";
import { Alert, Label, NativeSelect } from "@aangan/ui";

export const metadata: Metadata = { title: "Join your society" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  missing: "Choose your flat and how you live there.",
  invite: "This invite link no longer works. Ask your committee for the latest one.",
  save: "We couldn't send your request. Try again.",
};

const RELATIONS = [
  { value: "owner", label: "Owner" },
  { value: "tenant", label: "Tenant" },
  { value: "family", label: "Family member" },
  { value: "caretaker", label: "Caretaker for the owner" },
];

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { code } = await params;
  if (!INVITE_RE.test(code)) notFound();
  const { supabase, user } = await requireUser();
  if (!(await getProfile(user.id))) redirect(`/welcome?next=/join/${code}`);
  const { error } = await searchParams;

  const [{ data: society }, { data: units }] = await Promise.all([
    supabase.rpc("society_for_invite", { p_code: code }).maybeSingle<{ society_id: string; society_name: string }>(),
    supabase.rpc("units_for_invite", { p_code: code }),
  ]);
  if (!society) {
    return (
      <main className="mx-auto max-w-sm px-4 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Invite not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">{ERRORS.invite}</p>
        <Link href="/home" className="mt-6 inline-block text-sm text-primary underline">Go home</Link>
      </main>
    );
  }

  const byBlock = new Map<string, { unit_id: string; unit_number: string }[]>();
  for (const u of (units ?? []) as { unit_id: string; block_name: string; unit_number: string }[]) {
    byBlock.set(u.block_name, [...(byBlock.get(u.block_name) ?? []), u]);
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <Logo size="lg" className="mb-6" />
      <p className="text-sm text-muted-foreground">You&apos;re joining</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{society.society_name}</h1>

      {error && ERRORS[error] && (
        <Alert variant="error" className="mt-4">
          {ERRORS[error]}
        </Alert>
      )}

      {byBlock.size === 0 ? (
        <p className="mt-6 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          Your committee hasn&apos;t added the flats yet. Try this link again later.
        </p>
      ) : (
        <form action={requestJoin} className="mt-6 space-y-6">
          <input type="hidden" name="code" value={code} />
          <div className="space-y-1.5">
            <Label htmlFor="unit">Your flat</Label>
            <NativeSelect id="unit" name="unit" required defaultValue="">
              <option value="" disabled>Choose your flat</option>
              {[...byBlock.entries()].map(([block, list]) => (
                <optgroup key={block} label={`Block ${block}`}>
                  {list.map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>{block}-{u.unit_number}</option>
                  ))}
                </optgroup>
              ))}
            </NativeSelect>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">You are the</legend>
            {RELATIONS.map((r, i) => (
              <label key={r.value} className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
                <input type="radio" name="relation" value={r.value} required defaultChecked={i === 0} className="size-5 shrink-0 accent-[var(--color-primary)]" />
                {r.label}
              </label>
            ))}
          </fieldset>
          <SubmitButton className="w-full">Ask to join</SubmitButton>
          <p className="text-xs text-muted-foreground">Your committee approves new members. If your email is already on the society&apos;s list, you&apos;re in straight away.</p>
        </form>
      )}
    </main>
  );
}
