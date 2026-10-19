import type { Metadata } from "next";
import { Megaphone } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";

export const metadata: Metadata = { title: "Notices" };

export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Notices</h1>
      <EmptyState icon={Megaphone} title="No notices yet" body="Announcements from your committee will appear here." />
    </div>
  );
}
