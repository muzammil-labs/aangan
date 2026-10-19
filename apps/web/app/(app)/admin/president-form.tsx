import { Input } from "@aangan/ui";
import { SubmitButton } from "@/components/app/submit-button";
import { grantPresident } from "./actions";

export function PresidentForm({ societyId }: { societyId: string }) {
  return (
    <form action={grantPresident} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="society" value={societyId} />
      <label className="sr-only" htmlFor={`president-${societyId}`}>President&apos;s email</label>
      <Input id={`president-${societyId}`} name="email" type="email" required placeholder="president's email" className="w-56" />
      <SubmitButton variant="outline" size="sm">Make president</SubmitButton>
    </form>
  );
}
