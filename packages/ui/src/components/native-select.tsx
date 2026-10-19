import * as React from "react"

import { cn } from "../lib/cn"

/**
 * A styled native <select>. Native on purpose: it works in server-action forms without JavaScript,
 * phones show their own picker, and screen readers know it. Matches Input: 44px tall, 16px text on
 * phones (so iOS doesn't zoom), the same border and focus ring.
 */
function NativeSelect({ className, size = "default", ...props }: Omit<React.ComponentProps<"select">, "size"> & { size?: "default" | "sm" }) {
  return (
    <div data-slot="native-select" className={cn("relative", size === "default" ? "w-full" : "w-auto", className)}>
      <select
        className={cn(
          "w-full min-w-0 appearance-none rounded-lg border border-input bg-card ps-3 pe-9 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm",
          size === "default" ? "h-control" : "h-control md:h-control-dense"
        )}
        {...props}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  )
}

export { NativeSelect }
