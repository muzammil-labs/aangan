import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UserCheck } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { getMemberships, isCommittee, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Committee" };

export default async function CommitteePage() {
  const { user } = await requireUser();
  const memberships = await getMemberships(user.id);
  if (!isCommittee(memberships)) notFound();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Committee</h1>
      <EmptyState icon={UserCheck} title="Approvals and setup" body="Join requests, flats and roles for your society will be managed here." />
    </div>
  );
}
