"use client";

import { Button } from "@aangan/ui";

export function PrintButton() {
  return (
    <Button type="button" className="h-11 text-sm print:hidden" onClick={() => window.print()}>
      Print poster
    </Button>
  );
}
