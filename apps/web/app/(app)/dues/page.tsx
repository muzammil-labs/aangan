import type { Metadata } from "next";
import { IndianRupee } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";

export const metadata: Metadata = { title: "Dues" };

export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Dues</h1>
      <EmptyState icon={IndianRupee} title="No dues yet" body="Your maintenance invoices will appear here, payable by UPI straight to your society." />
    </div>
  );
}
