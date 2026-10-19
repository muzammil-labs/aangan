import type { Metadata } from "next";
import { SubmitButton } from "@/components/app/submit-button";
import { notFound } from "next/navigation";
import { Input } from "@aangan/ui";
import { isPlatformAdmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSociety } from "./actions";
import { PresidentForm } from "./president-form";

export const metadata: Metadata = { title: "Admin" };

const ERRORS: Record<string, string> = {
  name: "Enter a society name (2–120 characters).",
  slug: "The short name must be 3–60 lowercase letters, numbers or dashes.",
  upi: "That UPI ID doesn't look right (example: lakeview@okaxis).",
  taken: "That short name is already used.",
  save: "Couldn't save that. Try again.",
  email: "Enter a valid email address.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string; granted?: string }> }) {
  const { user } = await requireUser();
  if (!isPlatformAdmin(user.email)) notFound();
  const { error, created, granted } = await searchParams;

  const { data: societies } = await createAdminClient()
    .from("societies")
    .select("id, name, slug, status, plan, created_at")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Platform admin</h1>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">Create a society</h2>
        {error && ERRORS[error] && <p role="alert" className="mt-3 text-sm text-destructive">{ERRORS[error]}</p>}
        {created && <p role="status" className="mt-3 text-sm text-success">Society created.</p>}
        {granted && <p role="status" className="mt-3 text-sm text-success">President added. They get access when they log in.</p>}
        <form action={createSociety} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-sm font-medium">Name</label>
            <Input id="name" name="name" required placeholder="Lakeview Residency" className="h-11" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="slug" className="text-sm font-medium">Short name (for links)</label>
            <Input id="slug" name="slug" required pattern="[a-z0-9-]{3,60}" placeholder="lakeview-residency" className="h-11" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="upi_id" className="text-sm font-medium">Society business UPI ID (optional for now)</label>
            <Input id="upi_id" name="upi_id" placeholder="lakeview@okaxis" className="h-11" />
          </div>
          <div className="sm:col-span-2">
            <SubmitButton className="h-11 text-sm">Create society</SubmitButton>
          </div>
        </form>
      </section>

      <section>
        <h2 className="text-base font-semibold">Societies</h2>
        <ul className="mt-3 divide-y rounded-xl border bg-card">
          {(societies ?? []).length === 0 && <li className="p-4 text-sm text-muted-foreground">No societies yet.</li>}
          {(societies ?? []).map((s) => (
            <li key={s.id} className="space-y-3 p-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span>
                  <span className="font-medium">{s.name}</span>
                  <span className="ms-2 text-muted-foreground">/{s.slug}</span>
                </span>
                <span className="rounded-full bg-marigold-soft px-2 py-0.5 text-xs text-marigold-strong">{s.status}</span>
              </div>
              <PresidentForm societyId={s.id} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
