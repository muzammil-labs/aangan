"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button, Input, Textarea } from "@aangan/ui";
import { postNotice, type NoticeState } from "./actions";

export function NoticeForm() {
  const [state, action, pending] = useActionState<NoticeState, FormData>(postNotice, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-3 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">Post a notice</h2>
      {state.message && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
      {state.ok && <p role="status" className="text-sm text-success">Posted. Everyone sees it in their inbox.</p>}
      <div className="space-y-1.5">
        <label htmlFor="title" className="text-sm font-medium">Title</label>
        <Input id="title" name="title" required minLength={3} maxLength={140} placeholder="Water supply off on Sunday" className="h-11" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="body" className="text-sm font-medium">Message</label>
        <Textarea id="body" name="body" required rows={4} maxLength={5000} placeholder="Tank cleaning from 10am to 2pm. Please store water." />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="pinned" className="size-4 accent-[var(--color-primary)]" /> Pin to top</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="important" className="size-4 accent-[var(--color-primary)]" /> Important: also email everyone</label>
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-sm">{pending ? "Posting…" : "Post notice"}</Button>
    </form>
  );
}
