import type { Metadata } from "next";
import { Wrench } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";

export const metadata: Metadata = { title: "Complaints" };

export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Complaints</h1>
      <EmptyState icon={Wrench} title="No complaints yet" body="Something broken? You'll be able to report it here with a photo, and follow it until it's fixed." />
    </div>
  );
}
