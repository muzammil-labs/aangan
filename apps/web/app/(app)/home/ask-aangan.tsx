"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2, Send, Sparkles } from "lucide-react";
import { Alert, Button, Input, buttonVariants, cn } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import { askAangan, type AskResult } from "./ask-actions";

const SUGGESTIONS: MessageKey[] = ["ask.sugDues", "ask.sugPay", "ask.sugClubhouse", "ask.sugComplaint"];

const NEXT_STEP: Record<string, { href: string; label: MessageKey }> = {
  report_problem: { href: "/complaints/new", label: "shell.reportProblem" },
  my_complaints: { href: "/complaints", label: "ask.next.myComplaints" },
  pay_dues: { href: "/dues", label: "ask.next.payDues" },
  book_amenity: { href: "/amenities", label: "ask.next.bookAmenity" },
  read_notices: { href: "/notices", label: "ask.next.readNotices" },
  read_documents: { href: "/documents", label: "ask.next.readDocuments" },
  ask_committee: { href: "/complaints/new", label: "ask.next.askCommittee" },
};

export function AskAangan() {
  const { t } = useI18n();
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  const [pending, start] = useTransition();

  const ask = (q: string) => {
    const text = q.trim();
    if (text.length < 3 || pending) return;
    setAsked(text);
    setResult(null);
    start(async () => {
      try {
        setResult(await askAangan(text));
      } catch {
        setResult({ ok: false, message: t("ask.errFailed") });
      }
    });
  };

  const next = result?.ok ? NEXT_STEP[result.action] : undefined;

  return (
    <section aria-labelledby="ask-aangan" className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div className="flex items-center gap-2 border-b px-5 py-3.5">
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <h2 id="ask-aangan" className="text-sm font-semibold">{t("ask.title")}</h2>
        <span className="text-xs text-muted-foreground">{t("ask.hint")}</span>
      </div>
      <div className="space-y-3 px-5 py-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
        >
          <label htmlFor="ask-input" className="sr-only">{t("ask.label")}</label>
          <Input
            id="ask-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            autoComplete="off"
            placeholder={t("ask.placeholder")}
          />
          <Button type="submit" disabled={pending || question.trim().length < 3} className="shrink-0 gap-2">
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
            <span className="sr-only sm:not-sr-only">{t("ask.submit")}</span>
          </Button>
        </form>

        {!asked && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setQuestion(t(key));
                  ask(t(key));
                }}
                className="min-h-9 rounded-full border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground"
              >
                {t(key)}
              </button>
            ))}
          </div>
        )}

        <div aria-live="polite" className="space-y-3">
          {asked && pending && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t("ask.looking")}
            </p>
          )}
          {result && !result.ok && <Alert variant="error">{result.message}</Alert>}
          {result?.ok && (
            <div className="rounded-lg bg-muted/50 p-4">
              <p className="text-xs font-medium text-muted-foreground">{asked}</p>
              <p className="mt-1.5 text-sm leading-relaxed">{result.answer}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {next && (
                  <Link href={next.href} className={cn(buttonVariants({ size: "sm", variant: "outline" }), "gap-1.5 bg-card")}>
                    {t(next.label)} <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
                <span className="text-[11px] text-muted-foreground">{t("ask.aiNote")}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
