"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Alert, Button, Input, Label, Textarea } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { draftNotice, postNotice, type DraftResult, type NoticeState } from "./actions";

export function NoticeForm({ aiEnabled }: { aiEnabled: boolean }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<NoticeState, FormData>(postNotice, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [notes, setNotes] = useState("");
  const [telugu, setTelugu] = useState(false);
  const [draft, setDraft] = useState<DraftResult | null>(null);
  const [drafting, startDraft] = useTransition();
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  // Clear the AI notes once a notice is posted (adjusting state during render, not in an effect).
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.ok) {
      setNotes("");
      setDraft(null);
    }
  }

  const writeDraft = () =>
    startDraft(async () => {
      let r: DraftResult;
      try {
        r = await draftNotice(notes, telugu);
      } catch {
        r = { ok: false, message: t("notices.errDraft") };
      }
      setDraft(r);
      const form = formRef.current;
      if (!r.ok || !form) return;
      (form.elements.namedItem("title") as HTMLInputElement).value = r.title;
      (form.elements.namedItem("body") as HTMLTextAreaElement).value = r.body;
      (form.elements.namedItem("title") as HTMLInputElement).focus();
    });

  return (
    <form ref={formRef} action={action} className="space-y-3 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{t("notices.formTitle")}</h2>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">{t("notices.posted")}</Alert>}
      {aiEnabled && (
        <div className="space-y-2 rounded-lg border border-dashed bg-brand-soft/40 p-3">
          <Label htmlFor="notes" className="flex items-center gap-1.5">
            <Sparkles className="size-4 text-brand" aria-hidden="true" /> {t("notices.aiLabel")}
          </Label>
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder={t("notices.aiNotesPlaceholder")}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" variant="outline" size="sm" className="gap-1.5 bg-card" disabled={drafting || notes.trim().length < 3} onClick={writeDraft}>
              {drafting ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="size-3.5" aria-hidden="true" />}
              {drafting ? t("notices.writing") : t("notices.writeNotice")}
            </Button>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={telugu} onChange={(e) => setTelugu(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-primary)]" /> {t("notices.addTelugu")}
            </label>
          </div>
          <div aria-live="polite">
            {draft && !draft.ok && <p className="text-sm text-destructive">{draft.message}</p>}
            {draft?.ok && <p className="text-sm text-muted-foreground">{t("notices.draftFilled")}</p>}
          </div>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="title">{t("notices.titleLabel")}</Label>
        <Input id="title" name="title" required minLength={3} maxLength={140} placeholder={t("notices.titlePlaceholder")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="body">{t("notices.messageLabel")}</Label>
        <Textarea id="body" name="body" required rows={4} maxLength={5000} placeholder={t("notices.messagePlaceholder")} />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="pinned" className="size-5 shrink-0 accent-[var(--color-primary)]" /> {t("notices.pin")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="important" className="size-5 shrink-0 accent-[var(--color-primary)]" /> {t("notices.emailEveryone")}</label>
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("notices.posting") : t("notices.post")}</Button>
    </form>
  );
}
