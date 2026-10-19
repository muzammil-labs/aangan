import { FLAT_TEMPLATE_CSV } from "@aangan/core";

export function GET() {
  return new Response(`﻿${FLAT_TEMPLATE_CSV}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="aangan-flats-template.csv"',
    },
  });
}
