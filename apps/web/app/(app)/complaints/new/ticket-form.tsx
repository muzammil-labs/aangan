"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, LoaderCircle, Sparkles } from "lucide-react";
import { categorise } from "@aangan/core";
import { Alert, Button, Label, NativeSelect, Textarea } from "@aangan/ui";
import { COMPLAINT_CATEGORIES } from "@/lib/complaints";
import { classifyPhoto, createTicket, type PhotoSuggestion } from "./actions";

const LABELS = Object.fromEntries(COMPLAINT_CATEGORIES.map((c) => [c.key, c.label]));

/** Shrinks a photo on the phone (≤1600px JPEG) so upload and AI reading are fast on mobile data. */
async function compress(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

type Suggestion = Extract<PhotoSuggestion, { ok: true }>;
type Reading = { state: "idle" } | { state: "reading" } | { state: "done"; suggestion: Suggestion } | { state: "no_issue" } | { state: "failed" };

export function TicketForm({ units, aiEnabled }: { units: { id: string; label: string }[]; aiEnabled: boolean }) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string | null>(null); // set only when the resident picks one
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const keywordGuess = useMemo(() => categorise(description), [description]);
  const ai = reading.state === "done" ? reading.suggestion : null;
  const chosen = category ?? ai?.category ?? keywordGuess;
  // The AI's title only fits while the description is still the AI's own.
  const title = ai && description.trim() === ai.description ? ai.title : "";

  async function onPhoto(file: File | null) {
    setPhoto(null);
    setPreview(file ? URL.createObjectURL(file) : null);
    setReading({ state: "idle" });
    if (!file) return;
    const small = await compress(file);
    setPhoto(small);
    if (!aiEnabled) return;
    setReading({ state: "reading" });
    const data = new FormData();
    data.set("photo", small);
    try {
      const r = await classifyPhoto(data);
      if (!r.ok) return setReading({ state: "failed" });
      if (!r.isIssue || r.confidence < 0.4) return setReading({ state: "no_issue" });
      setReading({ state: "done", suggestion: r });
      setDescription((d) => (d.trim() ? d : r.description || r.title));
    } catch {
      setReading({ state: "failed" });
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    data.set("category", chosen);
    data.set("title", title);
    data.delete("photo");
    if (photo) data.set("photo", photo);
    startTransition(async () => {
      const result = await createTicket(data);
      if (!result.ok) setError(result.message);
      else router.push(`/complaints/${result.id}${result.photoError ? "?photo=failed" : ""}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <Alert variant="error">{error}</Alert>}

      <div className="space-y-2">
        <label htmlFor="photo" className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-card p-4 text-sm text-muted-foreground hover:bg-accent">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of an unsent photo
            <img src={preview} alt="Photo to attach" className="max-h-56 rounded-lg object-contain" />
          ) : (
            <>
              <Camera className="size-7 text-brand" aria-hidden="true" />
              <span className="font-medium text-foreground">Take or choose a photo</span>
              <span>{aiEnabled ? "We'll read it and fill in the details for you" : "Optional, but it helps fix things faster"}</span>
            </>
          )}
        </label>
        <input id="photo" name="photo" type="file" accept="image/*" capture="environment" className="sr-only"
          onChange={(e) => onPhoto(e.target.files?.[0] ?? null)} />

        <div aria-live="polite" className="text-sm">
          {reading.state === "reading" && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Reading your photo…
            </p>
          )}
          {reading.state === "done" && (
            <p className="flex items-start gap-2 rounded-lg bg-brand-soft px-3 py-2.5 text-brand-strong">
              <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Looks like <strong>{LABELS[reading.suggestion.category]}</strong>. We filled in the details; check them before sending.
              </span>
            </p>
          )}
          {reading.state === "no_issue" && (
            <p className="text-muted-foreground">We couldn&apos;t spot a problem in this photo. Describe it below.</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">What&apos;s wrong?</Label>
        <Textarea id="description" name="description" required minLength={3} maxLength={2000} rows={4} value={description}
          onChange={(e) => setDescription(e.target.value)} placeholder="Kitchen tap leaking since morning" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="category">Category</Label>
        <NativeSelect id="category" value={chosen} onChange={(e) => setCategory(e.target.value)}>
          {COMPLAINT_CATEGORIES.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
              {!category && key === chosen && (ai || description) ? " (suggested)" : ""}
            </option>
          ))}
        </NativeSelect>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Where?</legend>
        {units.map((u, i) => (
          <label key={u.id} className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
            <input type="radio" name="unit" value={u.id} defaultChecked={i === 0} className="size-5 shrink-0 accent-[var(--color-primary)]" />
            My flat ({u.label})
          </label>
        ))}
        <label className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
          <input type="radio" name="unit" value="" defaultChecked={units.length === 0} className="size-5 shrink-0 accent-[var(--color-primary)]" />
          Common area (lobby, lift, parking, garden…)
        </label>
      </fieldset>

      <Button type="submit" disabled={pending || reading.state === "reading"} className="w-full">
        {pending ? "Sending…" : reading.state === "reading" ? "Reading photo…" : "Send complaint"}
      </Button>
    </form>
  );
}
