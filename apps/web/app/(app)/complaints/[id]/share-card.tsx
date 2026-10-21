"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { Alert, Button, buttonVariants } from "@aangan/ui";
import { CopyButton } from "@/components/app/copy-button";
import { createJobLink, stopJobLink, type ShareState } from "./actions";

type Labels = { title: string; intro: string; create: string; creating: string; whatsapp: string; copy: string; copied: string; revoke: string; shownOnce: string; live: string | null };

/** Committee: send the assigned staff member a no-login job link, on WhatsApp or copied. */
export function ShareCard({ ticketId, labels }: { ticketId: string; labels: Labels }) {
  const [state, action, pending] = useActionState<ShareState, FormData>(createJobLink, {});
  return (
    <section className="space-y-3 rounded-xl border border-brand/30 bg-brand-soft/60 p-5" aria-labelledby="share-heading">
      <div>
        <h2 id="share-heading" className="flex items-center gap-2 text-base font-semibold text-brand-strong">
          <Send className="size-4" aria-hidden="true" /> {labels.title}
        </h2>
        <p className="mt-1 text-sm text-brand-strong/80">{labels.intro}</p>
      </div>

      {state.url && state.whatsapp ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <a href={state.whatsapp} target="_blank" rel="noreferrer" className={buttonVariants()}>
              {labels.whatsapp}
            </a>
            <CopyButton text={state.url} label={labels.copy} copiedLabel={labels.copied} />
          </div>
          <p className="text-xs text-muted-foreground">{labels.shownOnce}</p>
        </div>
      ) : (
        <form action={action}>
          <input type="hidden" name="ticket" value={ticketId} />
          <Button type="submit" disabled={pending}>{pending ? labels.creating : labels.create}</Button>
        </form>
      )}
      {state.message && <Alert variant="error">{state.message}</Alert>}

      {labels.live && !state.url && (
        <form action={stopJobLink} className="flex flex-wrap items-center justify-between gap-2 border-t border-brand/20 pt-3">
          <input type="hidden" name="ticket" value={ticketId} />
          <p className="text-xs text-brand-strong/80">{labels.live}</p>
          <Button type="submit" variant="outline" size="sm" className="bg-card">{labels.revoke}</Button>
        </form>
      )}
    </section>
  );
}
