"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { createAmenity, type AmenityState } from "./actions";

export function AmenityForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<AmenityState, FormData>(createAmenity, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">{t("amenities.form.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("amenities.form.body")}</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{state.ok}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="am-name">{t("amenities.form.name")}</Label>
          <Input id="am-name" name="name" required minLength={2} maxLength={80} placeholder={t("amenities.form.namePlaceholder")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-desc">{t("amenities.form.desc")}</Label>
          <Input id="am-desc" name="description" maxLength={500} placeholder={t("amenities.form.descPlaceholder")} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="am-open">{t("amenities.form.opens")}</Label>
          <Input id="am-open" name="open_time" type="time" required defaultValue="06:00" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-close">{t("amenities.form.closes")}</Label>
          <Input id="am-close" name="close_time" type="time" required defaultValue="22:00" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-slot">{t("amenities.form.slotLength")}</Label>
          <NativeSelect id="am-slot" name="slot_minutes" defaultValue="60">
            <option value="30">{t("amenities.form.slot30")}</option>
            <option value="60">{t("amenities.form.slot60")}</option>
            <option value="90">{t("amenities.form.slot90")}</option>
            <option value="120">{t("amenities.form.slot120")}</option>
            <option value="180">{t("amenities.form.slot180")}</option>
            <option value="240">{t("amenities.form.slot240")}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-adv">{t("amenities.form.advance")}</Label>
          <Input id="am-adv" name="advance_days" type="number" min={1} max={60} defaultValue={14} required />
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("amenities.form.saving") : t("amenities.form.add")}</Button>
    </form>
  );
}
