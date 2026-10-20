import { randomUUID } from "node:crypto";
import { appHost } from "@aangan/config";
import { DOCUMENT_EXTENSION, sniffDocument } from "@aangan/core";
import { DOCUMENT_KEYS, MAX_DOCUMENT_BYTES } from "@/lib/documents";
import { requireSociety } from "@/lib/society";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "society-documents";
const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status });

/** Committee uploads a PDF or photo. The type is decided from the file's bytes, never its name. */
export async function POST(request: Request) {
  const { supabase, user, society, can } = await requireSociety();
  if (!society || !can("notices.manage")) return fail("Only the committee can add documents.", 403);

  // Route handlers don't get the origin check server actions have; the session cookie is SameSite=Lax, and this closes the rest.
  const origin = request.headers.get("origin");
  if (origin) {
    // Behind a CDN the Host header can differ from the public address, so also accept the forwarded host and APP_URL's host.
    const allowed = [request.headers.get("host"), request.headers.get("x-forwarded-host"), new URL(request.url).host, appHost()];
    let host = "";
    try {
      host = new URL(origin).host;
    } catch {
      /* malformed Origin: treated as a mismatch below */
    }
    if (!allowed.includes(host)) return fail("That request came from another site.", 403);
  }
  // Refuse an oversized body from its declared length, before it is read into memory.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_DOCUMENT_BYTES + 512 * 1024) return fail("That file is over 5 MB. Compress it and try again.", 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("That upload didn't arrive. Try again.");
  }
  const title = String(form.get("title") ?? "").trim();
  const category = String(form.get("category") ?? "");
  const file = form.get("file");

  if (title.length < 3 || title.length > 120) return fail("Give the document a title (3–120 characters).");
  if (!DOCUMENT_KEYS.includes(category)) return fail("Choose a category.");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a file.");
  if (file.size > MAX_DOCUMENT_BYTES) return fail("That file is over 5 MB. Compress it and try again.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffDocument(bytes);
  if (!mime) return fail("Only PDF, JPEG or PNG files can be added.");

  const path = `${society.id}/${randomUUID()}.${DOCUMENT_EXTENSION[mime]}`;
  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) return fail("The file didn't upload. Try again.", 502);

  const { error } = await supabase.from("documents").insert({
    society_id: society.id,
    title,
    category,
    path,
    mime,
    bytes: bytes.length,
    uploaded_by: user.id,
  });
  if (error) {
    await admin.storage.from(BUCKET).remove([path]); // don't leave an orphan file behind
    return fail("Couldn't save the document. Try again.", 500);
  }
  return Response.json({ ok: true });
}
