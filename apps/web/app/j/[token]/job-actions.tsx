"use client";

import { useActionState } from "react";
import { Camera, Check, Footprints } from "lucide-react";
import { Alert, Button } from "@aangan/ui";
import { compressPhoto } from "@/lib/compress-photo";
import { addJobPhoto, markDone, onMyWay, type JobState } from "./actions";

export type JobLabels = {
  onMyWay: string;
  arriveIn: string;
  etas: { value: number; label: string }[];
  onTheWay: string | null;
  addPhoto: string;
  photoAdded: string;
  done: string;
  noPhoto: string;
  noCamera: string;
  notVisible: string;
  doneWithoutPhoto: string;
  sending: string;
};

const big = "min-h-14 w-full justify-center gap-2 text-base";

function Message({ state, ok }: { state: JobState; ok?: string }) {
  if (state.message) return <Alert variant="error">{state.message}</Alert>;
  if (state.ok && ok) return <Alert variant="success">{ok}</Alert>;
  return null;
}

/** One big button for the step the staff member is on, so it works on a small phone with one thumb. */
export function JobActions({ token, status, hasAfter, labels }: { token: string; status: string; hasAfter: boolean; labels: JobLabels }) {
  const [wayState, wayAction, wayPending] = useActionState<JobState, FormData>(onMyWay, {});
  const [photoState, photoAction, photoPending] = useActionState<JobState, FormData>(async (prev, data) => {
    const file = data.get("photo");
    if (file instanceof File && file.size > 0) data.set("photo", await compressPhoto(file));
    return addJobPhoto(prev, data);
  }, {});
  const [doneState, doneAction, donePending] = useActionState<JobState, FormData>(markDone, {});

  return (
    <div className="space-y-6">
      {status !== "in_progress" ? (
        <form action={wayAction} className="space-y-3">
          <input type="hidden" name="token" value={token} />
          <fieldset className="space-y-3">
            <legend className="flex items-center gap-2 text-base font-semibold">
              <Footprints className="size-5 text-brand" aria-hidden="true" /> {labels.onMyWay}: {labels.arriveIn}
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {labels.etas.map((e) => (
                <Button key={e.value} type="submit" name="eta" value={e.value} variant="outline" className="min-h-14 text-base" disabled={wayPending}>
                  {e.label}
                </Button>
              ))}
            </div>
          </fieldset>
          <Message state={wayState} />
        </form>
      ) : (
        labels.onTheWay && <p className="rounded-xl bg-brand-soft p-4 text-base text-brand-strong">{labels.onTheWay}</p>
      )}

      <form action={photoAction} className="space-y-3">
        <input type="hidden" name="token" value={token} />
        <label className="block space-y-2">
          <span className="flex items-center gap-2 text-base font-semibold">
            <Camera className="size-5 text-brand" aria-hidden="true" /> {labels.addPhoto}
          </span>
          <input
            name="photo"
            type="file"
            accept="image/*"
            capture="environment"
            required
            className="block w-full text-base file:me-3 file:min-h-12 file:rounded-lg file:border file:bg-card file:px-4 file:text-base file:font-medium"
          />
        </label>
        <Button type="submit" variant="outline" className={big} disabled={photoPending}>
          {photoPending ? labels.sending : labels.addPhoto}
        </Button>
        <Message state={photoState} ok={labels.photoAdded} />
      </form>

      <form action={doneAction} className="space-y-3">
        <input type="hidden" name="token" value={token} />
        <Button type="submit" className={big} disabled={donePending || !hasAfter}>
          <Check className="size-5" aria-hidden="true" /> {donePending ? labels.sending : labels.done}
        </Button>
        {!hasAfter && (
          <details className="rounded-xl border bg-card p-4">
            <summary className="min-h-11 cursor-pointer text-base font-medium">{labels.noPhoto}</summary>
            <fieldset className="mt-3 space-y-2">
              {[
                { value: "no_camera", label: labels.noCamera },
                { value: "not_visible", label: labels.notVisible },
              ].map((r) => (
                <label key={r.value} className="flex min-h-12 items-center gap-3 rounded-lg border px-3 text-base has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                  <input type="radio" name="reason" value={r.value} required className="size-5 accent-[var(--color-primary)]" />
                  {r.label}
                </label>
              ))}
              <Button type="submit" variant="outline" className={big} disabled={donePending}>
                {labels.doneWithoutPhoto}
              </Button>
            </fieldset>
          </details>
        )}
        <Message state={doneState} />
      </form>
    </div>
  );
}
