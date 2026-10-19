import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@aangan/ui";

const TONES = {
  brand: "bg-brand-soft text-brand",
  marigold: "bg-marigold-soft text-marigold-strong",
  danger: "bg-destructive/10 text-destructive",
  neutral: "bg-muted text-muted-foreground",
} as const;

/** A headline number with context, e.g. "₹4,125 due · by 10 Oct". The whole card links when `href` is set. */
export function StatCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "brand",
  href,
  footer,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: keyof typeof TONES;
  href?: string;
  footer?: React.ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
        <span className={cn("inline-flex size-9 items-center justify-center rounded-lg", TONES[tone])}>
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-xl font-semibold sm:text-2xl tracking-tight tabular-nums">{value}</p>
      {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
      {footer && <div className="mt-4">{footer}</div>}
    </>
  );
  const cls = "block min-w-0 rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] sm:p-5";
  return href ? (
    <Link href={href} className={cn(cls, "transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-[0_6px_20px_-12px_rgb(0_0_0/0.25)]")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A titled card with an optional "View all" link; content is usually a list. */
export function SectionCard({
  title,
  href,
  linkLabel = "View all",
  children,
  className,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]", className)}>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {href && (
          <Link href={href} className="inline-flex min-h-8 items-center gap-1 text-sm font-medium text-brand hover:underline">
            {linkLabel} <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Thin progress bar with an accessible label. */
export function Progress({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={label}>
      <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${v}%` }} />
    </div>
  );
}

/** Empty line inside a SectionCard. */
export function EmptyRow({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
