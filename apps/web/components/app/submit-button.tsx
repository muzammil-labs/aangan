"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@aangan/ui";

/**
 * A submit button that shows the form is working: disabled and labelled "…" while the server action
 * runs, with aria-busy for screen readers. Use it in server-component forms (client forms using
 * useActionState already show their own pending state).
 */
export function SubmitButton({ children, pendingLabel, ...props }: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending, data } = useFormStatus();
  // When a form has several submit buttons (Approve / Reject), only the one that was pressed shows "…".
  const pressed = pending && (!props.name || data?.get(props.name as string) === props.value);
  return (
    <Button type="submit" disabled={pending} aria-busy={pressed || undefined} {...props}>
      {pressed ? (pendingLabel ?? "Working…") : children}
    </Button>
  )
}
