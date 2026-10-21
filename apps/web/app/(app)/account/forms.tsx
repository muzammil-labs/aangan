"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { deleteAccount, saveEmailPrefs, updateProfile, type AccountState } from "./actions";

export function ProfileForm({ name, lang }: { name: string; lang: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<AccountState, FormData>(updateProfile, {});
  return (
    <form action={action} className="space-y-4 p-5">
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="full_name">{t("account.name")}</Label>
          <Input id="full_name" name="full_name" required maxLength={120} defaultValue={name} autoComplete="name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="preferred_lang">{t("language.label")}</Label>
          <NativeSelect id="preferred_lang" name="preferred_lang" defaultValue={lang}>
            <option value="en">{t("language.names.en")}</option>
            <option value="te">{t("account.langTe")}</option>
            <option value="hi">{t("account.langHi")}</option>
            <option value="ur">{t("account.langUr")}</option>
          </NativeSelect>
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("account.saving") : t("notifications.save")}</Button>
    </form>
  );
}

export function DeleteForm({ blocked }: { blocked: boolean }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<AccountState, FormData>(deleteAccount, {});
  return (
    <form action={action} className="space-y-4 p-5">
      <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
        <li>{t("account.deleteLeave")}</li>
        <li>{t("account.deleteData")}</li>
        <li>{t("account.deleteKept")}</li>
        <li>{t("account.deleteFinal")}</li>
      </ul>
      {blocked && (
        <Alert variant="warning">{t("account.blocked")}</Alert>
      )}
      {state.message && <Alert variant="error">{state.message}</Alert>}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required disabled={blocked} className="mt-0.5 size-5 shrink-0 accent-[var(--color-destructive)]" />
        <span>{t("account.confirm")}</span>
      </label>
      <Button type="submit" variant="destructive" disabled={pending || blocked}>{pending ? t("account.deleting") : t("account.deleteButton")}</Button>
    </form>
  );
}

type EmailLabels = { money: string; complaints: string; notices: string; save: string };

/** Three switches: which kinds of notification also arrive by email. */
export function EmailForm({ prefs, labels }: { prefs: { email_money: boolean; email_complaints: boolean; email_notices: boolean }; labels: EmailLabels }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(saveEmailPrefs, {});
  const options = [
    { name: "email_money", label: labels.money, on: prefs.email_money },
    { name: "email_complaints", label: labels.complaints, on: prefs.email_complaints },
    { name: "email_notices", label: labels.notices, on: prefs.email_notices },
  ];
  return (
    <form action={action} className="space-y-3">
      <fieldset className="space-y-2">
        {options.map((o) => (
          <label key={o.name} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 text-sm has-[:checked]:border-brand">
            <input type="checkbox" name={o.name} defaultChecked={o.on} className="size-4 shrink-0 accent-[var(--color-primary)]" />
            {o.label}
          </label>
        ))}
      </fieldset>
      <div aria-live="polite">
        {state.message && <Alert variant="error">{state.message}</Alert>}
        {state.ok && <Alert variant="success">{state.ok}</Alert>}
      </div>
      <Button type="submit" disabled={pending}>{labels.save}</Button>
    </form>
  );
}
