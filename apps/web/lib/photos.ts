import { randomUUID } from "node:crypto";
import sharp, { type OutputInfo } from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";

// Complaint photos (docs/specs/security.md upload pipeline): re-encoded on the server, which drops all
// metadata including GPS location; stored in the private ticket-media bucket; shown via short-lived links.

const BUCKET = "ticket-media";
const MAX_BYTES = 8 * 1024 * 1024;

export class PhotoError extends Error {}

export async function storeTicketPhoto(opts: {
  societyId: string;
  ticketId: string;
  file: File;
  createdBy: string;
  kind?: "before" | "after";
}) {
  const { societyId, ticketId, file, createdBy, kind = "before" } = opts;
  if (file.size === 0) return;
  const stored = await uploadTicketPhoto({ societyId, ticketId, file });
  await createAdminClient().from("ticket_media").insert({
    society_id: societyId,
    ticket_id: ticketId,
    path: stored.path,
    kind,
    bytes: stored.bytes,
    width: stored.width,
    height: stored.height,
    created_by: createdBy,
  });
}

/** Re-encodes and stores a photo without recording it; the caller records it (staff job links do this in job_act). */
export async function uploadTicketPhoto(opts: { societyId: string; ticketId: string; file: File }) {
  const { societyId, ticketId, file } = opts;
  if (file.size === 0) throw new PhotoError("Choose a photo first.");
  if (file.size > MAX_BYTES) throw new PhotoError("That photo is too large.");
  if (!file.type.startsWith("image/")) throw new PhotoError("Only photos can be attached.");

  let output: { data: Buffer; info: OutputInfo };
  try {
    output = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate() // apply the camera's orientation before the metadata is dropped
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new PhotoError("That file isn't a photo we can read.");
  }

  const path = `${societyId}/${ticketId}/${randomUUID()}.jpg`;
  const admin = createAdminClient();
  const { error } = await admin.storage.from(BUCKET).upload(path, output.data, { contentType: "image/jpeg", upsert: false });
  if (error) throw new PhotoError("The photo didn't upload. Try again.");
  return { path, bytes: output.info.size, width: output.info.width, height: output.info.height };
}

/** Removes a stored photo that couldn't be recorded, so storage holds nothing the database doesn't know about. */
export async function removeTicketPhoto(path: string) {
  await createAdminClient().storage.from(BUCKET).remove([path]);
}

/** Short-lived (10 minute) links for photos the caller has already been allowed to see via RLS. */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrls(paths, 600);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as [string, string]] : [])));
}
