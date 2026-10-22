import type { Metadata } from "next";
import QRCode from "qrcode";
import { absoluteUrl } from "@aangan/config";
import { palette } from "@aangan/ui";
import { PrintButton } from "@/components/app/print-button";
import { requireCommittee } from "@/lib/committee";
import { Logo } from "@/components/app/logo";

export const metadata: Metadata = { title: "Lobby poster" };

export default async function PosterPage() {
  const { supabase, society } = await requireCommittee();
  const { data } = await supabase.from("societies").select("invite_code").eq("id", society.id).single();
  const url = absoluteUrl(`/join/${data?.invite_code}`);
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, width: 320, color: { dark: palette.teal900, light: palette.white } });

  return (
    <div className="mx-auto max-w-xl space-y-6 rounded-2xl border bg-white p-8 text-center text-stone-900 print:border-0 print:p-0">
      <Logo tone="print" size="lg" className="justify-center text-stone-900" />
      <h1 className="text-3xl font-semibold">{society.name}</h1>
      <p className="text-lg">Scan to join your society on Aangan</p>
      <p className="text-lg" lang="te">మీ సొసైటీలో చేరడానికి స్కాన్ చేయండి</p>
      <div className="mx-auto w-80" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code to join" />
      <ol className="mx-auto max-w-sm space-y-1 text-left text-base">
        <li>1. Open your phone camera and point it at the code</li>
        <li>2. Log in with Google or your email</li>
        <li>3. Pick your flat. The committee approves you</li>
      </ol>
      <p className="break-all text-xs text-stone-500">{url}</p>
      <PrintButton />
      <p className="text-sm print:hidden">
        <a href="/committee/poster/cards" className="font-medium text-brand underline underline-offset-2">Print join cards for the help desk</a>
      </p>
    </div>
  );
}
