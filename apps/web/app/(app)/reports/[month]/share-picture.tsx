"use client";

import { useState } from "react";
import { Button } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";

type Lang = "en" | "te";

/**
 * Shares the report picture. On phones the system share sheet gets the picture itself (so it lands in the
 * WhatsApp group as an image); elsewhere it is saved as a file. One button per language, because a society's group
 * is often read in both.
 */
export function SharePicture({ month, society, monthLabel }: { month: string; society: string; monthLabel: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<Lang | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function share(lang: Lang) {
    setBusy(lang);
    setNote(null);
    try {
      const res = await fetch(`/reports/${month}/image?lang=${lang}`);
      if (!res.ok) throw new Error(String(res.status));
      const file = new File([await res.blob()], `aangan-clear-${month}-${lang}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: t("report.shareText", { society, month: monthLabel }) });
        return;
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
      setNote(t("report.downloaded"));
    } catch (e) {
      // Closing the share sheet is not an error.
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote(t("report.shareFailed"));
    } finally {
      setBusy(null);
    }
  }

  const langs: { lang: Lang; label: string }[] = [
    { lang: "en", label: t("report.langEn") },
    { lang: "te", label: t("report.langTe") },
  ];
  return (
    <div className="space-y-2 print:hidden">
      <div className="flex flex-wrap gap-2">
        {langs.map(({ lang, label }) => (
          <Button key={lang} type="button" variant="outline" className="min-h-11 bg-card" disabled={busy !== null} onClick={() => share(lang)}>
            {busy === lang ? t("report.working") : t("report.sharePictureIn", { lang: label })}
          </Button>
        ))}
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground">{note}</p>
    </div>
  );
}
