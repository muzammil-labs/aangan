"use client";

import { useActionState, useRef, useState } from "react";
import { Camera, LoaderCircle, Sparkles } from "lucide-react";
import { Alert, Button, Input, Label } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { compressPhoto } from "@/lib/compress-photo";
import { readScreenshot, submitUtr, type ScreenshotReading, type UtrState } from "./actions";

type Reading = { state: "idle" | "reading" } | { state: "done"; result: ScreenshotReading };

/**
 * After paying by UPI: the 12-digit UTR goes to the treasurer. For one bill (`invoiceId`) or the whole statement (`unitId`).
 * With AI on, a screenshot of the payment can fill the UTR, amount and date, and warns if the money went somewhere other
 * than the society's UPI ID. It only fills the form: the resident checks it and sends, and the treasurer still confirms.
 */
export function UtrForm({ invoiceId, unitId, defaultAmount, today, aiEnabled = false }: { invoiceId?: string; unitId?: string; defaultAmount: string; today: string; aiEnabled?: boolean }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<UtrState, FormData>(submitUtr, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [reading, setReading] = useState<Reading>({ state: "idle" });

  async function onScreenshot(file: File | undefined) {
    if (!file) return;
    setReading({ state: "reading" });
    let result: ScreenshotReading;
    try {
      const data = new FormData();
      data.set("photo", await compressPhoto(file, 1600));
      result = await readScreenshot(data);
    } catch {
      result = { ok: false, reason: "unreadable" };
    }
    if (result.ok && formRef.current) {
      const set = (name: string, value: string) => {
        const el = formRef.current!.elements.namedItem(name) as HTMLInputElement | null;
        if (el && value) el.value = value;
      };
      set("utr", result.utr);
      set("amount", result.amount);
      set("paid_on", result.date);
    }
    setReading({ state: "done", result });
  }

  if (state.ok) {
    return <Alert variant="info">{t("utr.thanks")}</Alert>;
  }
  return (
    <form ref={formRef} action={action} className="space-y-3">
      {invoiceId ? <input type="hidden" name="invoice" value={invoiceId} /> : <input type="hidden" name="unit" value={unitId} />}
      {state.error && <Alert variant="error">{t(`utr.errors.${state.error}`)}</Alert>}

      {aiEnabled && (
        <div className="space-y-2 rounded-lg border border-dashed border-brand/40 bg-brand-soft/40 p-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-card px-3 text-sm font-medium text-brand shadow-sm ring-1 ring-border hover:bg-brand-soft focus-within:ring-2 focus-within:ring-ring">
              <Camera className="size-4" aria-hidden="true" /> {t("utr.screenshot.button")}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={reading.state === "reading"}
                onChange={(e) => {
                  onScreenshot(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {reading.state === "idle" && <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t("utr.screenshot.hint")}</p>}
          </div>
          <div aria-live="polite" className="space-y-2 text-sm">
            {reading.state === "reading" && (
              <p className="inline-flex items-center gap-2 text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {t("utr.screenshot.reading")}
              </p>
            )}
            {reading.state === "done" && <ReadingNotes result={reading.result} />}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="utr">{t("utr.label")}</Label>
        <Input id="utr" name="utr" inputMode="numeric" autoComplete="off" required placeholder={t("utr.placeholder")} aria-describedby="utr-help" className="tracking-wider" />
        <p id="utr-help" className="text-xs text-muted-foreground">{t("utr.help")}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="amount">{t("utr.amount")}</Label>
          <Input id="amount" name="amount" inputMode="decimal" required defaultValue={defaultAmount} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paid_on">{t("utr.paidOn")}</Label>
          <Input id="paid_on" name="paid_on" type="date" required defaultValue={today} max={today} />
        </div>
      </div>
      <Button type="submit" disabled={pending} className="h-auto min-h-11 w-full whitespace-normal py-2">{pending ? t("utr.sending") : t("utr.submit")}</Button>
    </form>
  );
}

/** What the screenshot said, in words: what was filled, who was paid, and anything the resident should look at first. */
function ReadingNotes({ result }: { result: ScreenshotReading }) {
  const { t } = useI18n();
  if (!result.ok) {
    const key = result.reason === "not_payment" ? "notPayment" : result.reason === "limit" ? "limit" : "unreadable";
    return <p className="text-muted-foreground">{t(`utr.screenshot.${key}`)}</p>;
  }
  const complete = result.utr !== "" && result.amount !== "" && result.date !== "";
  const payee = result.payee.vpa ?? result.payee.name;
  return (
    <>
      <p className="inline-flex items-start gap-2 text-brand-strong">
        <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {complete ? t("utr.screenshot.filled") : t("utr.screenshot.partial")}
      </p>
      {result.check === "mismatch" && <Alert variant="error">{t("utr.screenshot.payeeMismatch", { payee, society: result.society })}</Alert>}
      {result.check === "unclear" && <Alert variant="info">{t("utr.screenshot.payeeUnclear")}</Alert>}
      {result.check === "match" && <p className="text-muted-foreground">{t("utr.screenshot.payeeMatch", { society: result.society })}</p>}
      {result.status === "failed" && <Alert variant="error">{t("utr.screenshot.failed")}</Alert>}
      {result.status === "pending" && <Alert variant="info">{t("utr.screenshot.pending")}</Alert>}
      <p className="text-xs text-muted-foreground">{t("utr.screenshot.notProof")}</p>
    </>
  );
}
