import type { Metadata } from "next";
import { CheckCircle2, CircleSlash } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { createT, dirOf, effectiveLocale, intlTag } from "@/lib/i18n";
import { hashJobToken, isJobToken } from "@/lib/job-links";
import { signedPhotoUrls } from "@/lib/photos";
import { createAdminClient } from "@/lib/supabase/admin";
import type { JobView } from "./actions";
import { JobActions } from "./job-actions";

// A staff member's view of one job, opened from a link shared on WhatsApp. No login, no app shell, minimal script.
// What it shows comes from job_view() (0019): never the resident's name or phone.

export const metadata: Metadata = { title: "Job", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function load(token: string): Promise<JobView> {
  if (!isJobToken(token)) return { state: "invalid" };
  const { data } = await createAdminClient().rpc("job_view", { p_hash: hashJobToken(token) });
  return (data ?? { state: "invalid" }) as JobView;
}

function Shell({ lang, children }: { lang: string; children: React.ReactNode }) {
  return (
    <main lang={lang} dir={dirOf(effectiveLocale(lang))} className="mx-auto min-h-dvh max-w-md bg-background px-4 py-6 text-foreground">
      <Logo className="mb-6 text-foreground" />
      {children}
    </main>
  );
}

export default async function JobPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await load(token);
  const locale = effectiveLocale(view.state === "ok" ? view.staff_lang : "en");
  const t = createT(locale);

  if (view.state !== "ok") {
    const text = view.state === "closed" ? t("job.closed") : view.state === "moved" ? t("job.moved") : t("job.invalid");
    const Icon = view.state === "closed" ? CheckCircle2 : CircleSlash;
    return (
      <Shell lang={locale}>
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center">
          <Icon className="size-10 text-brand" aria-hidden="true" />
          <p className="text-lg">{text}</p>
        </div>
      </Shell>
    );
  }

  const urls = await signedPhotoUrls([...view.before, ...view.after]);
  const time = (iso: string) => new Date(iso).toLocaleTimeString(intlTag(locale), { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  const where = view.area === "unit" && view.flat ? t("job.flat", { flat: view.flat }) : t("job.common");

  return (
    <Shell lang={locale}>
      <article className="space-y-6">
        <header className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {t("job.title", { number: view.number })} · {t("job.forName", { name: view.staff_name })}
          </p>
          <h1 className="text-2xl font-semibold leading-snug">{view.title}</h1>
          <p className="text-base font-medium">{where}</p>
        </header>

        {(view.description || view.before.length > 0) && (
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold text-muted-foreground">{t("job.problem")}</h2>
            {view.description && <p className="whitespace-pre-line text-base">{view.description}</p>}
            {view.before.filter((p) => urls[p]).map((p) => (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
              <img key={p} src={urls[p]} alt={t("job.residentPhoto")} className="w-full rounded-lg border object-cover" />
            ))}
          </section>
        )}

        {view.status === "resolved" ? (
          <p className="flex items-start gap-3 rounded-xl bg-brand-soft p-4 text-base text-brand-strong">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> {t("job.thanks", { name: view.staff_name })}
          </p>
        ) : (
          <JobActions
            token={token}
            status={view.status}
            hasAfter={view.after.length > 0}
            labels={{
              onMyWay: t("job.onMyWay"),
              arriveIn: t("job.arriveIn"),
              etas: [
                { value: 15, label: t("job.minutes", { count: 15 }) },
                { value: 30, label: t("job.minutes", { count: 30 }) },
                { value: 60, label: t("job.hour") },
                { value: 120, label: t("job.hours", { count: 2 }) },
              ],
              onTheWay: view.eta_at ? t("job.onTheWay", { time: time(view.eta_at) }) : null,
              addPhoto: t("job.addPhoto"),
              photoAdded: t("job.photoAdded"),
              done: t("job.done"),
              noPhoto: t("job.noPhoto"),
              noCamera: t("job.noCamera"),
              notVisible: t("job.notVisible"),
              doneWithoutPhoto: t("job.doneWithoutPhoto"),
              sending: t("job.sending"),
            }}
          />
        )}

        {view.after.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">{t("job.yourPhotos")}</h2>
            <div className="grid grid-cols-3 gap-2">
              {view.after.filter((p) => urls[p]).map((p) => (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                <img key={p} src={urls[p]} alt={t("job.yourPhotos")} className="aspect-square w-full rounded-lg border object-cover" />
              ))}
            </div>
          </section>
        )}

        <p className="text-xs text-muted-foreground">{t("job.footer")}</p>
      </article>
    </Shell>
  );
}
