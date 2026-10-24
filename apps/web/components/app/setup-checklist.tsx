import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Progress } from "@/components/app/dashboard";
import { getT } from "@/lib/i18n-server";

export type SetupStep = { key: string; title: string; body: string; href: string; done: boolean; optional?: boolean };

/** First-week guide for a new society's committee. Disappears once every required step is done (optional steps don't hold it open). */
export async function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const t = await getT();
  const done = steps.filter((s) => s.done).length;
  if (steps.every((s) => s.done || s.optional)) return null;
  const next = steps.find((s) => !s.done);

  return (
    <section className="rounded-xl border border-brand/30 bg-brand-soft/60 p-5" aria-labelledby="setup-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="setup-heading" className="text-base font-semibold text-brand-strong">{t("cm.setup.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("cm.setup.progress", { done, total: steps.length })}</p>
        </div>
        <div className="w-40">
          <Progress value={(done / steps.length) * 100} label={t("cm.setup.progressLabel", { done, total: steps.length })} />
        </div>
      </div>
      <ol className="mt-4 grid gap-2 md:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Link
              href={s.href}
              className="flex items-start gap-3 rounded-lg border bg-card p-3.5 transition-colors hover:border-brand/40"
              aria-label={s.done ? t("cm.setup.stepDone", { title: s.title }) : s === next ? t("cm.setup.stepNext", { title: s.title }) : s.title}
            >
              <span
                className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                  s.done ? "border-brand bg-brand text-primary-foreground" : s === next ? "border-brand text-brand" : "text-muted-foreground"
                }`}
                aria-hidden="true"
              >
                {s.done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-medium ${s.done ? "text-muted-foreground line-through" : ""}`}>{s.title}</span>
                {!s.done && <span className="block text-xs text-muted-foreground">{s.body}</span>}
              </span>
              {s === next && <ArrowRight className="mt-1 size-4 shrink-0 text-brand" aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
