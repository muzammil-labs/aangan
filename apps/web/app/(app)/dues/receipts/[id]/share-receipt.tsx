"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@aangan/ui";

/** Shares the receipt as a picture (WhatsApp and friends) where the phone allows it; otherwise downloads the picture. */
export function ShareReceipt({ id, fileName, label }: { id: string; fileName: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const src = `/dues/receipts/${id}/image`;

  async function share() {
    setBusy(true);
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch {
      // Cancelling the share sheet lands here; nothing to tell the person.
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="outline" onClick={share} disabled={busy} className="gap-2">
      <Share2 className="size-4" aria-hidden="true" />{label}
    </Button>
  );
}
