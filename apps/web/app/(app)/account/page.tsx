import type { Metadata } from "next";
import { Download } from "lucide-react";
import { buttonVariants, cn } from "@aangan/ui";
import { SectionCard } from "@/components/app/dashboard";
import { PageHeader } from "@/components/app/page-header";
import { getMemberships, getProfile, requireUser } from "@/lib/auth";
import { DeleteForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Your account" };

const MONEY_ROLES = ["president", "secretary", "treasurer"];

export default async function AccountPage() {
  const { user } = await requireUser();
  const [profile, memberships] = await Promise.all([getProfile(user.id), getMemberships(user.id)]);
  const blocked = memberships.some((m) => m.status === "active" && m.roles.some((r) => MONEY_ROLES.includes(r.role)));

  return (
    <div className="space-y-8">
      <PageHeader title="Your account" description={user.email ?? undefined} />

      <SectionCard title="Your details">
        <ProfileForm name={profile?.full_name ?? ""} lang={profile?.preferred_lang ?? "en"} />
      </SectionCard>

      <SectionCard title="Your data">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-sm text-muted-foreground">
            Download everything Aangan holds about you: your profile, memberships, complaints, payment submissions, bookings and
            notifications, as a file you can open or keep.
          </p>
          <a href="/account/export" className={cn(buttonVariants({ variant: "outline" }), "shrink-0 gap-2 bg-card")}>
            <Download className="size-4" aria-hidden="true" /> Download my data
          </a>
        </div>
      </SectionCard>

      <SectionCard title="Delete your account">
        <DeleteForm blocked={blocked} />
      </SectionCard>
    </div>
  );
}
