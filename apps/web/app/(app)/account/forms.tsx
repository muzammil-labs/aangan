"use client";

import { useActionState } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { deleteAccount, saveEmailPrefs, updateProfile, type AccountState } from "./actions";

export function ProfileForm({ name, lang }: { name: string; lang: string }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(updateProfile, {});
  return (
    <form action={action} className="space-y-4 p-5">
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="full_name">Your name</Label>
          <Input id="full_name" name="full_name" required maxLength={120} defaultValue={name} autoComplete="name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="preferred_lang">Language</Label>
          <NativeSelect id="preferred_lang" name="preferred_lang" defaultValue={lang}>
            <option value="en">English</option>
            <option value="te">తెలుగు (coming soon)</option>
            <option value="hi">हिन्दी (coming soon)</option>
            <option value="ur">اردو (coming soon)</option>
          </NativeSelect>
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}

export function DeleteForm({ blocked }: { blocked: boolean }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(deleteAccount, {});
  return (
    <form action={action} className="space-y-4 p-5">
      <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
        <li>You leave your society and lose access straight away.</li>
        <li>Your name, email and notifications are deleted.</li>
        <li>Complaints you raised and payments for your flat stay in the society&apos;s records, without your name, because the society must keep its accounts.</li>
        <li>This can&apos;t be undone. To use Aangan again you&apos;d join with the society&apos;s invite link.</li>
      </ul>
      {blocked && (
        <Alert variant="warning">You&apos;re the president, secretary or treasurer. Hand that role to someone else in Committee, Members before deleting your account.</Alert>
      )}
      {state.message && <Alert variant="error">{state.message}</Alert>}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required disabled={blocked} className="mt-0.5 size-5 shrink-0 accent-[var(--color-destructive)]" />
        <span>I understand that my account will be deleted permanently.</span>
      </label>
      <Button type="submit" variant="destructive" disabled={pending || blocked}>{pending ? "Deleting…" : "Delete my account"}</Button>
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
