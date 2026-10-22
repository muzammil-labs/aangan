import type { Metadata } from "next";
import { Download } from "lucide-react";
import { buttonVariants, cn } from "@aangan/ui";
import { SectionCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { getMemberships, getProfile, requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { DeleteForm, EmailForm, ProfileForm } from "./forms";
import { PushSwitch } from "./push-switch";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("shell.yourAccount") };
}

const MONEY_ROLES = ["president", "secretary", "treasurer"];

export default async function AccountPage() {
  const { supabase, user } = await requireUser();
  const [profile, memberships, t, { data: prefs }] = await Promise.all([
    getProfile(user.id),
    getMemberships(user.id),
    getT(),
    supabase.from("notification_prefs").select("email_money, email_complaints, email_notices").eq("profile_id", user.id).maybeSingle(),
  ]);
  const blocked = memberships.some((m) => m.status === "active" && m.roles.some((r) => MONEY_ROLES.includes(r.role)));

  return (
    <div className="space-y-8">
      <PageHeader title={t("shell.yourAccount")} description={user.email ?? undefined} />

      <SectionCard title={t("account.details")}>
        <ProfileForm name={profile?.full_name ?? ""} lang={profile?.preferred_lang ?? "en"} />
      </SectionCard>

      <section id="email" className="scroll-mt-20">
        <SectionCard title={t("notifications.title")}>
          <div className="space-y-4 p-5">
            <p className="max-w-xl text-sm text-muted-foreground">{t("notifications.intro")}</p>
            {!user.email && <p className="text-sm font-medium">{t("notifications.noEmail")}</p>}
            <EmailForm
              prefs={prefs ?? { email_money: true, email_complaints: true, email_notices: true }}
              labels={{ money: t("notifications.money"), complaints: t("notifications.complaints"), notices: t("notifications.notices"), save: t("notifications.save") }}
            />
          </div>
        </SectionCard>
      </section>

      {process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && (
        <section id="push" className="scroll-mt-20">
          <SectionCard title={t("push.title")}>
            <div className="space-y-4 p-5">
              <p className="max-w-xl text-sm text-muted-foreground">{t("push.intro")}</p>
              <PushSwitch publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY} />
            </div>
          </SectionCard>
        </section>
      )}

      <SectionCard title={t("account.dataTitle")}>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-sm text-muted-foreground">
            {t("account.dataBody")}
          </p>
          <a href="/account/export" className={cn(buttonVariants({ variant: "outline" }), "shrink-0 gap-2 bg-card")}>
            <Download className="size-4" aria-hidden="true" /> {t("account.download")}
          </a>
        </div>
      </SectionCard>

      <SectionCard title={t("account.deleteTitle")}>
        <DeleteForm blocked={blocked} />
      </SectionCard>
    </div>
  );
}
