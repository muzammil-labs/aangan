import { getT } from "@/lib/i18n-server";
import { requireSociety } from "@/lib/society";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "society-documents";
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

/** Members open a document through a 60-second signed link, after the database has confirmed they may see it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const { supabase } = await requireSociety();
  const { data: doc } = await supabase.from("documents").select("path, title, mime").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!doc) return new Response(t("documents.err.notFound"), { status: 404 });

  const safeName = `${String(doc.title).replace(/[^\w .-]+/g, "").trim() || "document"}.${EXT[doc.mime as string] ?? "bin"}`;
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUrl(doc.path as string, 60, { download: safeName });
  if (error || !data?.signedUrl) return new Response(t("documents.err.unavailable"), { status: 502 });
  return Response.redirect(data.signedUrl, 302);
}
