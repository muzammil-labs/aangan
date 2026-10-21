"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Input, Label, Textarea } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { createPoll, type PollState } from "./actions";

export function PollForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PollState, FormData>(createPoll, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">{t("polls.formTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("polls.formBlurb")}</p>
      </div>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{t("polls.started")}</Alert>}
      <div className="space-y-1.5">
        <Label htmlFor="question">{t("polls.questionLabel")}</Label>
        <Input id="question" name="question" required minLength={5} maxLength={200} placeholder={t("polls.questionPlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="details">{t("polls.detailsLabel")}</Label>
        <Textarea id="details" name="details" rows={2} maxLength={1000} placeholder={t("polls.detailsPlaceholder")} />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div className="space-y-1.5">
          <Label htmlFor="options">{t("polls.choicesLabel")}</Label>
          <Textarea id="options" name="options" required rows={4} placeholder={t("polls.choicesPlaceholder")} />
        </div>
        <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="days">{t("polls.openFor")}</Label>
          <select id="days" name="days" defaultValue="7" className="h-11 w-full rounded-lg border bg-card px-3 text-sm">
            <option value="1">{t("polls.dayOne", { count: 1 })}</option>
            <option value="3">{t("polls.dayMany", { count: 3 })}</option>
            <option value="7">{t("polls.dayMany", { count: 7 })}</option>
            <option value="14">{t("polls.dayMany", { count: 14 })}</option>
            <option value="30">{t("polls.dayMany", { count: 30 })}</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quorum">{t("polls.quorumLabel")}</Label>
          <select id="quorum" name="quorum" defaultValue="0" className="h-11 w-full rounded-lg border bg-card px-3 text-sm">
            <option value="0">{t("polls.quorumNone")}</option>
            <option value="25">{t("polls.quorumFlats", { percent: 25 })}</option>
            <option value="33">{t("polls.quorumFlats", { percent: 33 })}</option>
            <option value="50">{t("polls.quorumFlats", { percent: 50 })}</option>
            <option value="66">{t("polls.quorumFlats", { percent: 66 })}</option>
            <option value="75">{t("polls.quorumFlats", { percent: 75 })}</option>
          </select>
        </div>
        </div>
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("polls.starting") : t("polls.start")}</Button>
    </form>
  );
}
