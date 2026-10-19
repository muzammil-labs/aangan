import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../lib/cn"

const alertVariants = cva("rounded-lg border px-3 py-2.5 text-sm leading-relaxed", {
  variants: {
    variant: {
      error: "border-destructive/40 bg-destructive/5 text-destructive",
      success: "border-success/40 bg-success/5 text-success",
      warning: "border-warning/40 bg-warning/5 text-warning",
      info: "border-brand/30 bg-brand-soft text-brand-strong",
    },
  },
  defaultVariants: { variant: "info" },
})

/**
 * One look for every form message. Errors are announced at once (role="alert"); everything else
 * politely (role="status"), so screen readers hear one atomic message, not a fragment.
 */
function Alert({ className, variant, ...props }: React.ComponentProps<"p"> & VariantProps<typeof alertVariants>) {
  return (
    <p
      data-slot="alert"
      role={variant === "error" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Alert, alertVariants }
