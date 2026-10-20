"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Alert, Button, Input, Label, Textarea } from "@aangan/ui";
import { draftNotice, postNotice, type DraftResult, type NoticeState } from "./actions";

export function NoticeForm({ aiEnabled }: { aiEnabled: boolean }) {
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
        r = { ok: false, message: "Couldn't write a draft right now. Try again in a minute." };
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
      <h2 className="text-base font-semibold">Post a notice</h2>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      {state.ok && <Alert variant="success">Posted. Everyone sees it in their inbox.</Alert>}
      {aiEnabled && (
        <div className="space-y-2 rounded-lg border border-dashed bg-brand-soft/40 p-3">
          <Label htmlFor="notes" className="flex items-center gap-1.5">
            <Sparkles className="size-4 text-brand" aria-hidden="true" /> Draft it for me (optional)
          </Label>
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="water off sunday 10-2, tank cleaning, store water"
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" variant="outline" size="sm" className="gap-1.5 bg-card" disabled={drafting || notes.trim().length < 3} onClick={writeDraft}>
              {drafting ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="size-3.5" aria-hidden="true" />}
              {drafting ? "Writing…" : "Write the notice"}
            </Button>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={telugu} onChange={(e) => setTelugu(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-primary)]" /> Add Telugu below
            </label>
          </div>
          <div aria-live="polite">
            {draft && !draft.ok && <p className="text-sm text-destructive">{draft.message}</p>}
            {draft?.ok && <p className="text-sm text-muted-foreground">Draft filled in below. Check the facts and edit before posting.</p>}
          </div>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required minLength={3} maxLength={140} placeholder="Water supply off on Sunday" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="body">Message</Label>
        <Textarea id="body" name="body" required rows={4} maxLength={5000} placeholder="Tank cleaning from 10am to 2pm. Please store water." />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="pinned" className="size-5 shrink-0 accent-[var(--color-primary)]" /> Pin to top</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="important" className="size-5 shrink-0 accent-[var(--color-primary)]" /> Important: also email everyone</label>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Posting…" : "Post notice"}</Button>
    </form>
  );
}
