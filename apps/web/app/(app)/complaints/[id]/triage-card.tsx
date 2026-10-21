"use client";

import { useActionState } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Alert, Button, Label, NativeSelect, Textarea } from "@aangan/ui";
import { decideTriage, suggestTriage, type TriageState } from "./triage-actions";

type Labels = {
  title: string; intro: string; suggest: string; suggesting: string; fromAi: string; fromRules: string; severity: string;
  severities: Record<"low" | "normal" | "high" | "urgent", string>; safety: string; staff: string; nobody: string; reply: string;
  use: string; dismiss: string; used: string; dismissed: string;
};

/** Committee: an editable suggestion (urgency, who to send, first reply). Nothing changes until "Use this". */
export function TriageCard({ ticketId, staff, labels }: { ticketId: string; staff: { id: string; name: string }[]; labels: Labels }) {
  const [suggested, suggest, suggesting] = useActionState<TriageState, FormData>(suggestTriage, {});
  const [decided, decide, deciding] = useActionState<TriageState, FormData>(decideTriage, {});
  const s = suggested.suggestion;

  return (
    <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="triage-heading">
      <div>
        <h2 id="triage-heading" className="flex items-center gap-2 text-base font-semibold">
          <Sparkles className="size-4 text-brand" aria-hidden="true" /> {labels.title}
        </h2>
        {!s && <p className="mt-1 text-sm text-muted-foreground">{labels.intro}</p>}
      </div>

      <div aria-live="polite" className="space-y-3">
        {suggested.message && <Alert variant={s ? "info" : "error"}>{suggested.message}</Alert>}
        {decided.done && <Alert variant="success">{decided.done === "used" ? labels.used : labels.dismissed}</Alert>}
        {decided.message && <Alert variant="error">{decided.message}</Alert>}

        {!s ? (
          <form action={suggest}>
            <input type="hidden" name="ticket" value={ticketId} />
            <Button type="submit" variant="outline" disabled={suggesting}>{suggesting ? labels.suggesting : labels.suggest}</Button>
          </form>
        ) : (
          !decided.done && (
            <form action={decide} className="space-y-3">
              <input type="hidden" name="ticket" value={ticketId} />
              <input type="hidden" name="suggestion" value={s.id} />
              <input type="hidden" name="orig_severity" value={s.severity} />
              <input type="hidden" name="orig_staff" value={s.staffId ?? ""} />
              <input type="hidden" name="orig_reply" value={s.reply} />
              <p className="text-xs text-muted-foreground">{s.source === "ai" ? labels.fromAi : labels.fromRules}{s.reason ? ` · ${s.reason}` : ""}</p>
              {s.safety && (
                <p className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {labels.safety}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="triage-severity">{labels.severity}</Label>
                  <NativeSelect id="triage-severity" name="severity" defaultValue={s.severity}>
                    {(["urgent", "high", "normal", "low"] as const).map((k) => (<option key={k} value={k}>{labels.severities[k]}</option>))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="triage-staff">{labels.staff}</Label>
                  <NativeSelect id="triage-staff" name="staff" defaultValue={s.staffId ?? ""}>
                    <option value="">{labels.nobody}</option>
                    {staff.map((x) => (<option key={x.id} value={x.id}>{x.name}</option>))}
                  </NativeSelect>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="triage-reply">{labels.reply}</Label>
                <Textarea id="triage-reply" name="reply" rows={3} maxLength={300} required defaultValue={s.reply} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="decision" value="use" disabled={deciding}>{labels.use}</Button>
                <Button type="submit" name="decision" value="dismiss" variant="outline" disabled={deciding} formNoValidate>{labels.dismiss}</Button>
              </div>
            </form>
          )
        )}
      </div>
    </section>
  );
}
