"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, LoaderCircle, Mic, Sparkles, Square, Users } from "lucide-react";
import { categorise } from "@aangan/core";
import { Alert, Button, Label, Textarea } from "@aangan/ui";
import { COMPLAINT_CATEGORIES, categoryLabel } from "@/lib/complaints";
import { useI18n } from "@/components/app/i18n-provider";
import { compressPhoto as compress } from "@/lib/compress-photo";
import { classifyPhoto, classifyVoice, createTicket, meToo, similarComplaints, type PhotoSuggestion, type SimilarComplaint, type VoiceSuggestion } from "./actions";

type Suggestion = Extract<PhotoSuggestion, { ok: true }>;
type Reading = { state: "idle" } | { state: "reading" } | { state: "done"; suggestion: Suggestion; ms: number } | { state: "no_issue" } | { state: "failed" };

type Voice = Extract<VoiceSuggestion, { ok: true }>;
type Listening = { state: "idle" } | { state: "recording"; left: number } | { state: "reading" } | { state: "done"; voice: Voice } | { state: "error"; message: string };

const VOICE_SECONDS = 45;
const RECORDER_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function TicketForm({ units, aiEnabled }: { units: { id: string; label: string }[]; aiEnabled: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string | null>(null); // set only when the resident picks one
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [isCommon, setIsCommon] = useState(units.length === 0);
  const [similar, setSimilar] = useState<SimilarComplaint[]>([]);
  const [listening, setListening] = useState<Listening>({ state: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);
  // The AI's text is typed into the box a couple of letters at a time; the resident typing (or anything else) stops it.
  const typing = useRef<ReturnType<typeof setInterval> | null>(null);
  const written = useRef("");
  const voice = listening.state === "done" ? listening.voice : null;
  const keywordGuess = useMemo(() => categorise(description), [description]);
  const ai = reading.state === "done" ? reading.suggestion : null;
  const chosen = category ?? ai?.category ?? voice?.category ?? keywordGuess;
  // The AI's title only fits while the description is still the AI's own.
  const title = ai && description.trim() === ai.description ? ai.title : voice && description.startsWith(voice.description) ? voice.title : "";

  // For common-area problems, look for an open complaint about the same thing (debounced while typing).
  useEffect(() => {
    const text = description.trim();
    if (!isCommon || text.length < 6) {
      const timer = setTimeout(() => setSimilar([]), 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => {
      similarComplaints(text, chosen).then(setSimilar).catch(() => setSimilar([]));
    }, 600);
    return () => clearTimeout(timer);
  }, [description, chosen, isCommon]);

  function stopTyping() {
    if (typing.current) clearInterval(typing.current);
    typing.current = null;
  }
  useEffect(() => stopTyping, []);

  function put(text: string) {
    written.current = text;
    setDescription(text);
  }

  /** Writes `text` into the description box, typed out unless the resident prefers reduced motion. */
  function typeIn(text: string) {
    stopTyping();
    if (text.length < 4 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return put(text);
    let shown = 0;
    typing.current = setInterval(() => {
      shown = Math.min(text.length, shown + 2);
      put(text.slice(0, shown));
      if (shown >= text.length) stopTyping();
    }, 18);
  }

  function onMeToo(id: string) {
    setError(null);
    startTransition(async () => {
      const r = await meToo(id);
      if (!r.ok) setError(r.message);
      else router.push(`/complaints/${id}?metoo=1`);
    });
  }

  async function onPhoto(file: File | null) {
    setPhoto(null);
    setPreview(file ? URL.createObjectURL(file) : null);
    setReading({ state: "idle" });
    if (!file) return;
    const small = await compress(file);
    setPhoto(small);
    if (!aiEnabled) return;
    await readPhoto(small);
  }

  /** Asks the AI to read the (already shrunk) photo. Any miss shows a message and a retry, never a blank. */
  async function readPhoto(small: File) {
    setReading({ state: "reading" });
    const data = new FormData();
    data.set("photo", small);
    try {
      const started = Date.now();
      const r = await classifyPhoto(data);
      if (!r.ok) return setReading({ state: "failed" });
      if (!r.isIssue || r.confidence < 0.4) return setReading({ state: "no_issue" });
      setReading({ state: "done", suggestion: r, ms: Date.now() - started });
      if (!written.current.trim()) typeIn(r.description || r.title);
    } catch {
      setReading({ state: "failed" });
    }
  }

  // False on the server and during hydration, then true where the browser can record: no mismatch.
  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
    () => false,
  );

  // Stops the microphone if the resident leaves the page mid-recording.
  useEffect(() => () => {
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.ondataavailable = null;
      recorder.current.onstop = null;
      recorder.current.stream.getTracks().forEach((track) => track.stop());
      recorder.current.stop();
    }
  }, []);

  async function startVoice() {
    setListening({ state: "idle" });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setListening({ state: "error", message: t("ticket.form.voice.noMic") });
    }
    const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    let left = VOICE_SECONDS;
    const tick = setInterval(() => {
      left -= 1;
      if (left <= 0) rec.stop();
      else setListening({ state: "recording", left });
    }, 1000);
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(tick);
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      const blob = new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" });
      if (blob.size === 0) return setListening({ state: "idle" });
      setListening({ state: "reading" });
      const data = new FormData();
      data.set("audio", new File([blob], "note", { type: blob.type }));
      try {
        const r = await classifyVoice(data);
        if (!r.ok) {
          const message = { unavailable: t("ticket.form.voice.unavailable"), too_long: t("ticket.form.voice.tooLong"), no_complaint: t("ticket.form.voice.noComplaint"), failed: t("ticket.form.voice.failed") }[r.reason];
          return setListening({ state: "error", message });
        }
        setListening({ state: "done", voice: r });
        // The English summary first (the committee reads it), then the resident's own words.
        if (!written.current.trim()) put(r.transcript && r.language !== "en" ? `${r.description}\n\n“${r.transcript}”` : r.description);
      } catch {
        setListening({ state: "error", message: t("ticket.form.voice.failed") });
      }
    };
    recorder.current = rec;
    rec.start();
    setListening({ state: "recording", left });
  }

  function stopVoice() {
    recorder.current?.stop();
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
            <img src={preview} alt={t("ticket.form.photoAlt")} className="max-h-56 rounded-lg object-contain" />
          ) : (
            <>
              <Camera className="size-7 text-brand" aria-hidden="true" />
              <span className="font-medium text-foreground">{t("ticket.form.photoCta")}</span>
              <span>{aiEnabled ? t("ticket.form.photoHelpAi") : t("ticket.form.photoHelp")}</span>
            </>
          )}
        </label>
        <input id="photo" name="photo" type="file" accept="image/*" capture="environment" className="sr-only"
          onChange={(e) => onPhoto(e.target.files?.[0] ?? null)} />

        <div aria-live="polite" className="text-sm">
          {reading.state === "reading" && (
            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {t("ticket.form.reading")}
            </div>
          )}
          {reading.state === "done" && (
            <div className="space-y-2.5 rounded-xl border border-brand/30 bg-brand-soft/60 px-4 py-3 text-brand-strong">
              <p className="flex items-center gap-2 font-medium">
                <Sparkles className="size-4 shrink-0" aria-hidden="true" /> {t("ticket.form.readDone")}
                <span className="ml-auto text-xs font-normal opacity-80">{t("ticket.form.answeredIn", { seconds: (reading.ms / 1000).toFixed(1) })}</span>
              </p>
              {reading.suggestion.title && (
                <p className="text-base font-semibold text-foreground">
                  <TypedLine key={reading.suggestion.title} text={reading.suggestion.title} />
                </p>
              )}
              <ConfidenceBar label={t("ticket.form.confidence")} value={reading.suggestion.confidence} />
              <p>
                {t("ticket.form.looksLike", { category: "\u0001" })
                  .split("\u0001")
                  .flatMap((part, i) => (i === 0 ? [part] : [<strong key="c">{categoryLabel(t, reading.suggestion.category)}</strong>, part]))}
              </p>
            </div>
          )}
          {reading.state === "no_issue" && (
            <p className="text-muted-foreground">{t("ticket.form.noIssue")}</p>
          )}
          {reading.state === "failed" && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-muted-foreground">
              <p className="min-w-0 flex-1">{t("ticket.form.readFailed")}</p>
              {photo && (
                <Button type="button" variant="outline" size="sm" onClick={() => readPhoto(photo)}>
                  {t("ticket.form.readRetry")}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {aiEnabled && voiceSupported && (
        <div className="space-y-2">
          {listening.state === "recording" ? (
            <Button type="button" variant="outline" onClick={stopVoice} className="w-full">
              <Square className="size-4" aria-hidden="true" /> {t("ticket.form.voice.stop", { seconds: listening.left })}
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={startVoice} disabled={listening.state === "reading" || pending} className="w-full">
              <Mic className="size-4" aria-hidden="true" /> {t("ticket.form.voice.cta")}
            </Button>
          )}
          <div aria-live="polite" className="text-sm">
            {listening.state === "idle" && <p className="text-muted-foreground">{t("ticket.form.voice.hint")}</p>}
            {listening.state === "recording" && <p className="text-muted-foreground">{t("ticket.form.voice.listening")}</p>}
            {listening.state === "reading" && (
              <p className="flex items-center gap-2 text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {t("ticket.form.voice.reading")}
              </p>
            )}
            {listening.state === "done" && listening.voice.transcript && <p className="rounded-lg bg-brand-soft px-3 py-2.5 text-brand-strong">{t("ticket.form.voice.heard", { text: listening.voice.transcript })}</p>}
            {listening.state === "error" && <p className="text-muted-foreground">{listening.message}</p>}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="description">{t("ticket.form.whatsWrong")}</Label>
        <Textarea id="description" name="description" required minLength={3} maxLength={2000} rows={4} value={description}
          onChange={(e) => { stopTyping(); put(e.target.value); }} placeholder={t("ticket.form.whatsWrongPlaceholder")} />
      </div>

      <div className="space-y-2">
        <p id="category-label" className="text-sm font-medium">{t("ticket.form.category")}</p>
        <div role="radiogroup" aria-labelledby="category-label" className="flex flex-wrap gap-2">
          {COMPLAINT_CATEGORIES.map(({ key }) => {
            const on = key === chosen;
            const suggested = on && !category && !!(ai || description);
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={on}
                data-key={key}
                aria-label={suggested ? t("ticket.form.suggestedOption", { label: categoryLabel(t, key) }) : undefined}
                onClick={() => setCategory(key)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors motion-reduce:transition-none ${on ? "border-brand bg-brand-soft font-medium text-brand-strong" : "bg-card text-muted-foreground hover:bg-accent"}`}
              >
                {suggested && <Sparkles className="size-3.5" aria-hidden="true" />}
                {categoryLabel(t, key)}
              </button>
            );
          })}
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("ticket.form.where")}</legend>
        {units.map((u, i) => (
          <label key={u.id} className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
            <input type="radio" name="unit" value={u.id} defaultChecked={i === 0} onChange={() => setIsCommon(false)} className="size-5 shrink-0 accent-[var(--color-primary)]" />
            {t("ticket.form.myFlat", { flat: u.label })}
          </label>
        ))}
        <label className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 text-sm">
          <input type="radio" name="unit" value="" defaultChecked={units.length === 0} onChange={() => setIsCommon(true)} className="size-5 shrink-0 accent-[var(--color-primary)]" />
          {t("ticket.form.common")}
        </label>
      </fieldset>

      {similar.length > 0 && (
        <section aria-live="polite" className="space-y-3 rounded-xl border border-brand/30 bg-brand-soft/60 p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-brand-strong">
            <Users className="size-4" aria-hidden="true" /> {t("ticket.form.similarTitle")}
          </p>
          <ul className="space-y-2">
            {similar.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">#{s.number} {s.title}</p>
                  <p className="text-xs text-muted-foreground">{s.affected === 1 ? t("ticket.form.affectedOne", { n: s.affected }) : t("ticket.form.affectedMany", { n: s.affected })}</p>
                </div>
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => onMeToo(s.id)} className="shrink-0 bg-card">
                  {t("ticket.form.meToo")}
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t("ticket.form.different")}</p>
        </section>
      )}

      <Button type="submit" disabled={pending || reading.state === "reading"} className="w-full">
        {pending ? t("ticket.form.sending") : reading.state === "reading" ? t("ticket.form.readingButton") : t("ticket.form.send")}
      </Button>
    </form>
  );
}

/** Text that types itself out unless the resident prefers reduced motion. Give it a `key` so new text starts over. */
function TypedLine({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setShown((n) => (n >= text.length ? n : n + 1)), 22);
    return () => clearInterval(timer);
  }, [text, reduced]);
  return <>{reduced ? text : text.slice(0, shown)}</>;
}

/** How sure the AI is, as a bar that fills in. Purely informational; the resident always checks the result. */
function ConfidenceBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setWidth(pct), 80);
    return () => clearTimeout(timer);
  }, [pct]);
  return (
    <div className="flex items-center gap-3 text-xs">
      <span>{label}</span>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1.5 flex-1 overflow-hidden rounded-full bg-brand/15">
        <div className="h-full rounded-full bg-brand transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${width}%` }} />
      </div>
      <b>{pct}%</b>
    </div>
  );
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}
