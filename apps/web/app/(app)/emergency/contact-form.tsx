"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { EMERGENCY_KINDS, emergencyKindLabel } from "@/lib/emergency";
import { addContact, type ContactState } from "./actions";

/** The committee adds a number residents need in a hurry. */
export function ContactForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<ContactState, FormData>(addContact, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="ec-kind">{t("emergency.kindLabel")}</Label>
        <NativeSelect id="ec-kind" name="kind" defaultValue="security_desk">
          {EMERGENCY_KINDS.map((k) => (
            <option key={k} value={k}>{emergencyKindLabel(t, k)}</option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ec-name">{t("emergency.name")}</Label>
        <Input id="ec-name" name="name" required minLength={2} maxLength={80} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ec-phone">{t("emergency.phone")}</Label>
        <Input id="ec-phone" name="phone" type="tel" inputMode="tel" required maxLength={20} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ec-sort">{t("emergency.order")}</Label>
        <Input id="ec-sort" name="sort" type="number" min={0} max={999} defaultValue={100} aria-describedby="ec-sort-hint" />
        <p id="ec-sort-hint" className="text-xs text-muted-foreground">{t("emergency.orderHint")}</p>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="available_24x7" className="size-4 accent-[var(--color-brand)]" />
        {t("emergency.available")}
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>{t("emergency.add")}</Button>
        <p aria-live="polite" className="text-sm">
          {state.ok && <span className="text-brand-strong">{state.ok}</span>}
        </p>
      </div>
      {state.message && <Alert variant="error" className="sm:col-span-2">{state.message}</Alert>}
    </form>
  );
}
