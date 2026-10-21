"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Input, Label, NativeSelect } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { DOCUMENT_CATEGORIES, documentCategoryLabel, MAX_DOCUMENT_BYTES } from "@/lib/documents";

export function UploadForm() {
  const { t } = useI18n();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = (form.elements.namedItem("file") as HTMLInputElement).files?.[0];
    if (file && file.size > MAX_DOCUMENT_BYTES) {
      setMessage({ kind: "error", text: t("documents.form.tooBig") });
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/documents/upload", { method: "POST", body: new FormData(form) });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setMessage({ kind: "error", text: json?.error ?? t("documents.form.failed") });
      } else {
        formRef.current?.reset();
        setMessage({ kind: "success", text: t("documents.form.success") });
        router.refresh();
      }
    } catch {
      setMessage({ kind: "error", text: t("documents.form.offline") });
    } finally {
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div>
        <h2 className="text-base font-semibold">{t("documents.form.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("documents.form.body")}</p>
      </div>
      {message && <Alert variant={message.kind}>{message.text}</Alert>}
      <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
        <div className="space-y-1.5">
          <Label htmlFor="doc-title">{t("documents.form.docTitle")}</Label>
          <Input id="doc-title" name="title" required minLength={3} maxLength={120} placeholder={t("documents.form.titlePlaceholder")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="doc-category">{t("documents.form.category")}</Label>
          <NativeSelect id="doc-category" name="category" defaultValue="bylaws">
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{documentCategoryLabel(t, c.key)}</option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="doc-file">{t("documents.form.file")}</Label>
        <input
          id="doc-file"
          name="file"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png"
          className="block w-full text-sm file:me-3 file:min-h-10 file:rounded-lg file:border file:bg-card file:px-3 file:text-sm file:font-medium"
        />
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("documents.form.uploading") : t("documents.form.add")}</Button>
    </form>
  );
}
