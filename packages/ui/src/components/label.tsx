import * as React from "react"

import { cn } from "../lib/cn"

/** Visible form label (never placeholder-only). Pair with htmlFor, or wrap the control. */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="label" className={cn("text-sm font-medium leading-snug", className)} {...props} />
}

export { Label }
