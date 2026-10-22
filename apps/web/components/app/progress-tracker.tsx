import { Check } from "lucide-react";
import { cn } from "@aangan/ui";

/**
 * Delivery-style progress for a complaint (board review §6.2): every step has a text label (never colour alone), the
 * current step is marked for screen readers, and it stacks vertically on narrow phones.
 */
export function ProgressTracker({ steps, current, label }: { steps: string[]; current: number; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-col gap-2 sm:flex-row sm:gap-0">
      {steps.map((step, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li
            key={step}
            aria-current={now ? "step" : undefined}
            className="flex items-center gap-2 sm:flex-1 sm:flex-col sm:gap-1.5 sm:text-center"
          >
            <span className="flex items-center sm:w-full">
              <span className={cn("hidden h-0.5 flex-1 sm:block", i === 0 ? "invisible" : done || now ? "bg-brand" : "bg-border")} aria-hidden="true" />
              <span
                className={cn(
                  "inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                  done ? "border-brand bg-brand text-primary-foreground" : now ? "border-brand bg-card text-brand" : "border-border bg-card text-muted-foreground",
                )}
                aria-hidden="true"
              >
                {done ? <Check className="size-4" /> : i + 1}
              </span>
              <span className={cn("hidden h-0.5 flex-1 sm:block", i === steps.length - 1 ? "invisible" : done ? "bg-brand" : "bg-border")} aria-hidden="true" />
            </span>
            <span className={cn("text-sm", now ? "font-semibold text-foreground" : done ? "text-foreground" : "text-muted-foreground")}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The tracker in one line, for lists: filled dots are done, the ringed dot is the step being waited for. The text
 * label says the same in words, so colour and shape are never the only signal.
 */
export function TrackerDots({ total, current, label }: { total: number; current: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex items-center gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn("size-2.5 rounded-full border", i < current ? "border-brand bg-brand" : i === current ? "border-brand bg-card ring-2 ring-brand/30" : "border-border bg-card")}
        />
      ))}
    </span>
  );
}
