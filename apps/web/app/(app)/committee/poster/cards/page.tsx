import type { Metadata } from "next";
import QRCode from "qrcode";
import { absoluteUrl } from "@aangan/config";
import { palette } from "@aangan/ui";
import { PrintButton } from "@/components/app/print-button";
import { requireCommittee } from "@/lib/committee";

export const metadata: Metadata = { title: "Join cards" };

/**
 * Four join cards on one A4 sheet, to hand out at the lobby help desk on join days (docs/runbooks/join-day.md).
 * Each card has the society's join QR, three steps in English and Telugu, and an optional help number
 * (?help=98480…). Printed black on white like the poster. The Telugu is a draft until the reviewer signs it off.
 */
export default async function JoinCardsPage({ searchParams }: { searchParams: Promise<{ help?: string }> }) {
  const { supabase, society } = await requireCommittee();
  const { help } = await searchParams;
  const helpNumber = (help ?? "").replace(/[^\d+ ]/g, "").slice(0, 16);
  const { data } = await supabase.from("societies").select("invite_code").eq("id", society.id).single();
  const url = absoluteUrl(`/join/${data?.invite_code}`);
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, width: 180, color: { dark: palette.teal900, light: palette.white } });

  const card = (i: number) => (
    <div key={i} className="flex flex-col items-center gap-2 border border-dashed border-stone-300 p-4 text-center text-stone-900">
      <p className="text-base font-semibold">{society.name} · Aangan</p>
      <div className="w-36" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code to join" />
      <ol className="space-y-0.5 text-left text-xs">
        <li>1. Scan the code with your phone camera</li>
        <li>2. Sign in with Google (or your email)</li>
        <li>3. Choose your flat. The committee approves you</li>
      </ol>
      <ol className="space-y-0.5 text-left text-xs" lang="te">
        <li>1. ఫోన్ కెమెరాతో కోడ్‌ను స్కాన్ చేయండి</li>
        <li>2. Google (లేదా మీ ఈమెయిల్)తో సైన్ ఇన్ చేయండి</li>
        <li>3. మీ ఫ్లాట్‌ను ఎంచుకోండి. కమిటీ ఆమోదిస్తుంది</li>
      </ol>
      <p className="text-xs">Pay maintenance by UPI and get a receipt. Report problems with a photo.</p>
      {helpNumber && <p className="text-xs font-medium">Help: {helpNumber} (WhatsApp)</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="space-y-2 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Join cards</h1>
        <p className="text-sm text-muted-foreground">
          Four cards to an A4 sheet, for the lobby help desk. To print a help number on them, add <code>?help=</code> and the
          number to this page&apos;s address.
        </p>
        <PrintButton label="Print cards" />
      </div>
      <div className="grid grid-cols-2 gap-0 bg-white">{[0, 1, 2, 3].map(card)}</div>
    </div>
  );
}
