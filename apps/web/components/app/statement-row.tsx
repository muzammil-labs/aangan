import Link from "next/link";
import { formatRupees } from "@aangan/core";
import { cn } from "@aangan/ui";

/** One line of money: what it is, a line of detail, and the amount (negative amounts are credits and show "−"). */
export function StatementRow({ label, detail, amountPaise, badge, href, strong }: {
  label: React.ReactNode; detail?: React.ReactNode; amountPaise: number; badge?: React.ReactNode; href?: string; strong?: boolean;
}) {
  const amount = amountPaise < 0 ? `−${formatRupees(-amountPaise)}` : formatRupees(amountPaise);
  const body = (
    <>
      <div className="min-w-0">
        <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", strong ? "font-semibold" : "font-medium")}>{label}{badge}</p>
        {detail && <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>}
      </div>
      <p className={cn("shrink-0 tabular-nums", strong && "text-lg font-semibold", amountPaise < 0 && "text-brand")}>{amount}</p>
    </>
  );
  return href ? (
    <li data-amount={amountPaise}><Link href={href} className="flex items-start justify-between gap-4 px-5 py-3 transition-colors hover:bg-accent focus-visible:bg-accent">{body}</Link></li>
  ) : (
    <li data-amount={amountPaise} className="flex items-start justify-between gap-4 px-5 py-3">{body}</li>
  );
}

export function StatusChip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", className)}>{children}</span>;
}
