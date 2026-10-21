import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/auth";
import { INVITE_RE } from "@/lib/join-redirect";
import { requestJoin } from "./actions";
import { AuthShell } from "@/components/app/auth-shell";
import { Alert, Label, NativeSelect } from "@aangan/ui";
import { createT } from "@/lib/i18n";
import { getPublicLocale } from "@/lib/i18n-public";

export async function generateMetadata(): Promise<Metadata> {
  return { title: createT(await getPublicLocale())("join.meta") };
}
export const dynamic = "force-dynamic";

const ERRORS = { missing: "join.errMissing", invite: "join.errInvite", save: "join.errSave" } as const;

const RELATIONS = [
  { value: "owner", label: "join.owner" },
  { value: "tenant", label: "join.tenant" },
  { value: "family", label: "join.family" },
  { value: "caretaker", label: "join.caretaker" },
] as const;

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
  const t = createT(await getPublicLocale());

  const [{ data: society }, { data: units }] = await Promise.all([
    supabase.rpc("society_for_invite", { p_code: code }).maybeSingle<{ society_id: string; society_name: string }>(),
    supabase.rpc("units_for_invite", { p_code: code }),
  ]);
  if (!society) {
    return (
      <AuthShell>
        <h1 className="text-2xl font-semibold tracking-tight">{t("join.notFoundTitle")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t(ERRORS.invite)}</p>
        <Link href="/home" className="mt-6 inline-block text-sm font-medium text-primary underline">{t("join.goHome")}</Link>
      </AuthShell>
    );
  }

  const byBlock = new Map<string, { unit_id: string; unit_number: string }[]>();
  for (const u of (units ?? []) as { unit_id: string; block_name: string; unit_number: string }[]) {
    byBlock.set(u.block_name, [...(byBlock.get(u.block_name) ?? []), u]);
  }

  return (
    <AuthShell>
      <p className="text-sm text-muted-foreground">{t("join.invitedTo")}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{society.society_name}</h1>

      {error && error in ERRORS && (
        <Alert variant="error" className="mt-4">
          {t(ERRORS[error as keyof typeof ERRORS])}
        </Alert>
      )}

      {byBlock.size === 0 ? (
        <p className="mt-6 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          {t("join.noFlats")}
        </p>
      ) : (
        <form action={requestJoin} className="mt-6 space-y-6">
          <input type="hidden" name="code" value={code} />
          <div className="space-y-1.5">
            <Label htmlFor="unit">{t("join.yourFlat")}</Label>
            <NativeSelect id="unit" name="unit" required defaultValue="">
              <option value="" disabled>{t("join.chooseFlat")}</option>
              {[...byBlock.entries()].map(([block, list]) => (
                <optgroup key={block} label={t("join.block", { block })}>
                  {list.map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>{block}-{u.unit_number}</option>
                  ))}
                </optgroup>
              ))}
            </NativeSelect>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("join.youAre")}</legend>
            {RELATIONS.map((r, i) => (
              <label key={r.value} className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
                <input type="radio" name="relation" value={r.value} required defaultChecked={i === 0} className="size-5 shrink-0 accent-[var(--color-primary)]" />
                {t(r.label)}
              </label>
            ))}
          </fieldset>
          <SubmitButton className="w-full">{t("join.ask")}</SubmitButton>
          <p className="text-xs text-muted-foreground">{t("join.approval")}</p>
        </form>
      )}
    </AuthShell>
  );
}
