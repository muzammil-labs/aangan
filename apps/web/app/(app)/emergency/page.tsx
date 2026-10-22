import type { Metadata } from "next";
import { Phone, Siren } from "lucide-react";
import { NATIONAL_NUMBERS, telHref } from "@aangan/core";
import { cn } from "@aangan/ui";
import { PageHeader } from "@/components/app/page-header";
import { SubmitButton } from "@/components/app/submit-button";
import { emergencyKindLabel } from "@/lib/emergency";
import { getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { removeContact } from "./actions";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Emergency" };

type Contact = { id: string; kind: string; name: string; phone: string; available_24x7: boolean };

const callButton = "inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-base font-semibold tabular-nums transition-colors";

/**
 * Numbers to call in a hurry: 112 first, always (it needs no setup and no committee), then the society's own.
 * Calling is the action; Aangan sends no alert itself, so nobody waits on an app in an emergency.
 */
export default async function EmergencyPage() {
  const { supabase, society, can } = await requireSociety();
  const t = await getT();
  const manage = !!society && (can("society.manage") || can("tickets.manage"));
  const { data } = society
    ? await supabase
        .from("emergency_contacts")
        .select("id, kind, name, phone, available_24x7")
        .eq("society_id", society.id)
        .order("sort")
        .order("name")
    : { data: [] };
  const contacts = (data ?? []) as Contact[];
  const [all, ...older] = NATIONAL_NUMBERS;

  return (
    <div className="space-y-6">
      <PageHeader title={t("emergency.title")} description={t("emergency.description")} />

      <section aria-labelledby="national" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 id="national" className="flex items-center gap-2 text-lg font-semibold">
              <Siren className="size-5 text-destructive" aria-hidden="true" /> {t("emergency.nationalTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("emergency.nationalBody")}</p>
          </div>
          <a
            href={telHref(all.phone)}
            aria-label={t("emergency.call", { name: t("emergency.national.all"), phone: all.phone })}
            className={cn(callButton, "bg-destructive px-6 text-xl text-primary-foreground hover:bg-destructive/90")}
          >
            <Phone className="size-5" aria-hidden="true" /> {all.phone}
          </a>
        </div>
        <p className="mt-4 text-xs font-medium text-muted-foreground">{t("emergency.olderNumbers")}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {older.map((n) => (
            <li key={n.key}>
              <a
                href={telHref(n.phone)}
                aria-label={t("emergency.call", { name: t(`emergency.national.${n.key}`), phone: n.phone })}
                className={cn(callButton, "min-h-11 border bg-card text-sm hover:bg-muted")}
              >
                <span className="font-normal text-muted-foreground">{t(`emergency.national.${n.key}`)}</span> {n.phone}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">{t("emergency.noAlerts")}</p>
      </section>

      {society ? (
        <section aria-labelledby="society-numbers" className="space-y-3">
          <h2 id="society-numbers" className="text-base font-semibold">{t("emergency.societyTitle", { society: society.name })}</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {contacts.length === 0 && <li className="p-4 text-sm text-muted-foreground">{t("emergency.societyEmpty")}</li>}
            {contacts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {emergencyKindLabel(t, c.kind)}
                    {c.available_24x7 ? ` · ${t("emergency.allDay")}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={telHref(c.phone)}
                    aria-label={t("emergency.call", { name: c.name, phone: c.phone })}
                    className={cn(callButton, "bg-primary text-primary-foreground hover:bg-primary/90")}
                  >
                    <Phone className="size-4" aria-hidden="true" /> {c.phone}
                  </a>
                  {manage && (
                    <form action={removeContact}>
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton variant="outline" size="sm" aria-label={t("emergency.removeLabel", { name: c.name })}>
                        {t("emergency.remove")}
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">{t("emergency.joinFirst")}</p>
      )}

      {manage && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-base font-semibold">{t("emergency.manageTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("emergency.manageHint")}</p>
          </div>
          <ContactForm />
        </section>
      )}
    </div>
  );
}
