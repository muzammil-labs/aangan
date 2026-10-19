"use client";

import { useActionState } from "react";
import { Alert, Button } from "@aangan/ui";
import { castVote, type PollState } from "./actions";

/** Radio choices plus a Vote button for one flat. Votes can't be changed, so the button says so. */
export function VoteForm({ pollId, unitId, flat, options, showFlat }: { pollId: string; unitId: string; flat: string; options: string[]; showFlat: boolean }) {
  const [state, action, pending] = useActionState<PollState, FormData>(castVote, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="poll" value={pollId} />
      <input type="hidden" name="unit" value={unitId} />
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{showFlat ? `Vote for flat ${flat}` : "Your flat's vote"}</legend>
        {options.map((o, i) => (
          <label key={i} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 text-sm transition-colors hover:bg-brand-surface has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
            <input type="radio" name="option" value={i} required className="size-4 shrink-0 accent-[var(--color-primary)]" />
            {o}
          </label>
        ))}
      </fieldset>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Voting…" : "Vote"}</Button>
        <span className="text-xs text-muted-foreground">One vote per flat. It can&apos;t be changed and stays secret.</span>
      </div>
    </form>
  );
}
