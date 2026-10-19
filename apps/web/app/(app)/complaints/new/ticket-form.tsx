"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { categorise } from "@aangan/core";
import { Button, Textarea } from "@aangan/ui";
import { createTicket } from "./actions";

const CATEGORIES: Array<[string, string]> = [
  ["plumbing", "Plumbing / leak"], ["electrical", "Electrical"], ["lift", "Lift"], ["water_supply", "Water supply"],
  ["housekeeping", "Cleaning / garbage"], ["security", "Security"], ["parking", "Parking"], ["garden", "Garden"],
  ["pest_control", "Pest control"], ["civil", "Civil / seepage / cracks"], ["noise", "Noise / neighbours"], ["other", "Something else"],
];

/** Shrinks a photo on the phone before upload (≤1600px JPEG) so it's fast on mobile data. */
async function compress(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function TicketForm({ units }: { units: { id: string; label: string }[] }) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const suggested = useMemo(() => categorise(description), [description]);
  const chosen = category ?? suggested;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    data.set("category", chosen);
    data.delete("photo");
    if (photo) data.set("photo", new File([await compress(photo)], "photo.jpg", { type: "image/jpeg" }));
    startTransition(async () => {
      const result = await createTicket(data);
      if (!result.ok) setError(result.message);
      else router.push(`/complaints/${result.id}${result.photoError ? "?photo=failed" : ""}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}

      <div>
        <label htmlFor="photo" className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-card p-4 text-sm text-muted-foreground hover:bg-accent">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of an unsent photo
            <img src={preview} alt="Photo to attach" className="max-h-56 rounded-lg object-contain" />
          ) : (
            <>
              <Camera className="size-7 text-brand" aria-hidden="true" />
              <span className="font-medium text-foreground">Take or choose a photo</span>
              <span>Optional, but it helps fix things faster</span>
            </>
          )}
        </label>
        <input
          id="photo"
          name="photo"
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setPhoto(f);
            setPreview(f ? URL.createObjectURL(f) : null);
          }}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="description" className="text-sm font-medium">What&apos;s wrong?</label>
        <Textarea id="description" name="description" required minLength={3} maxLength={2000} rows={4} value={description}
          onChange={(e) => setDescription(e.target.value)} placeholder="Kitchen tap leaking since morning" />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="category" className="text-sm font-medium">Category</label>
        <select id="category" value={chosen} onChange={(e) => setCategory(e.target.value)} className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm">
          {CATEGORIES.map(([key, label]) => (
            <option key={key} value={key}>{label}{!category && key === suggested && description ? " (suggested)" : ""}</option>
          ))}
        </select>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Where?</legend>
        {units.map((u, i) => (
          <label key={u.id} className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
            <input type="radio" name="unit" value={u.id} defaultChecked={i === 0} className="size-4 accent-[var(--color-primary)]" />
            My flat ({u.label})
          </label>
        ))}
        <label className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
          <input type="radio" name="unit" value="" defaultChecked={units.length === 0} className="size-4 accent-[var(--color-primary)]" />
          Common area (lobby, lift, parking, garden…)
        </label>
      </fieldset>

      <Button type="submit" disabled={pending} className="h-11 w-full text-sm">{pending ? "Sending…" : "Send complaint"}</Button>
    </form>
  );
}
