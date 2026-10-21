"use client";

import { useActionState } from "react";
import { Alert, Button } from "@aangan/ui";
import { signOffBalances, type SetupState } from "./actions";

/** The opening-balance sign-off button. Shows the database's refusal (e.g. "you imported these") in plain words. */
export function SignOffForm({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(signOffBalances, {});
  return (
    <form action={action} className="flex flex-col items-start gap-2 sm:items-end">
      <Button type="submit" disabled={pending}>{pending ? pendingLabel : label}</Button>
      {state.message && <Alert variant="error" className="max-w-sm">{state.message}</Alert>}
    </form>
  );
}
