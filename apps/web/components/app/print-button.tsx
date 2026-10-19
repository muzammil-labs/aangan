"use client";

import { Button } from "@aangan/ui";

export function PrintButton({ label = "Print poster" }: { label?: string }) {
  return (
    <Button type="button" className="print:hidden" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
