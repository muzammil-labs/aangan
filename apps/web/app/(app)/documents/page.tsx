import type { Metadata } from "next";
import Link from "next/link";
import { Download, FileImage, FileText, FolderOpen } from "lucide-react";
import { cn } from "@aangan/ui";
import { SectionCard } from "@/components/app/dashboard";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { DOCUMENT_CATEGORIES, documentLabel, fileSize } from "@/lib/documents";
import { dateLabel } from "@/lib/money";
import { requireSociety } from "@/lib/society";
import { removeDocument } from "./actions";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Documents" };

type Doc = { id: string; title: string; category: string; mime: string; bytes: number; created_at: string; uploader: { full_name: string } | null };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams;
  const { supabase, society, can } = await requireSociety();
  if (!society) return <EmptyState icon={FolderOpen} title="Join your society first" body="Bylaws, minutes and reports from your committee will be kept here." />;
  const manager = can("notices.manage");
  const filter = DOCUMENT_CATEGORIES.some((c) => c.key === cat) ? cat : undefined;

  let query = supabase
    .from("documents")
    .select("id, title, category, mime, bytes, created_at, uploader:profiles(full_name)")
    .eq("society_id", society.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  if (filter) query = query.eq("category", filter);
  const { data } = await query;
  const docs = (data ?? []) as unknown as Doc[];

  return (
    <div className="space-y-6">
      <PageHeader title="Documents" description={`${society.name} · bylaws, meeting minutes, audit reports and circulars`} />
      {manager && <UploadForm />}

      <nav aria-label="Filter by category" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {[{ key: undefined, label: "All" }, ...DOCUMENT_CATEGORIES].map((c) => (
          <Link
            key={c.key ?? "all"}
            href={c.key ? `/documents?cat=${c.key}` : "/documents"}
            aria-current={filter === c.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors",
              filter === c.key ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-accent",
            )}
          >
            {c.label}
          </Link>
        ))}
      </nav>

      {docs.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title={filter ? "Nothing in this category" : "No documents yet"}
          body={manager ? "Add your bylaws and last AGM minutes so every resident can find them." : "Bylaws, minutes and reports from your committee will appear here."}
        />
      ) : (
        <SectionCard title={`${docs.length} document${docs.length === 1 ? "" : "s"}`}>
          <ul className="divide-y">
            {docs.map((d) => {
              const Icon = d.mime === "application/pdf" ? FileText : FileImage;
              return (
                <li key={d.id} className="flex items-center gap-4 px-5 py-3.5">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {documentLabel(d.category)} · {fileSize(d.bytes)} · added {dateLabel(d.created_at)}
                      {d.uploader?.full_name ? ` by ${d.uploader.full_name}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {manager && (
                      <form action={removeDocument}>
                        <input type="hidden" name="id" value={d.id} />
                        <button type="submit" className="min-h-9 px-1 text-xs text-muted-foreground underline hover:text-foreground">Remove</button>
                      </form>
                    )}
                    <a
                      href={`/documents/${d.id}/download`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium text-brand transition-colors hover:bg-brand-soft"
                    >
                      <Download className="size-4" aria-hidden="true" /> Open
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
