"use client";

import { useEffect } from "react";
import { createT } from "@/lib/i18n";
import { reportBrowserError } from "@/lib/report-client";

const en = createT("en");
const te = createT("te");

// Last resort: replaces the whole page (including the root layout) if that layout itself fails. It can't rely on the
// app's stylesheet, so it carries its own minimal inline styles.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportBrowserError(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#FAFAF7", color: "#1C1917" }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "4rem 1rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.75rem", margin: 0 }}>
            <span lang="en" style={{ display: "block" }}>{en("errors.globalTitle")}</span>
            <span lang="te" style={{ display: "block", fontSize: "1.4rem", marginTop: "0.5rem" }}>{te("errors.globalTitle")}</span>
          </h1>
          <p lang="en" style={{ maxWidth: "28rem", color: "#57534E" }}>{en("errors.globalBody")}</p>
          <p lang="te" style={{ maxWidth: "28rem", color: "#57534E", margin: 0 }}>{te("errors.globalBody")}</p>
          <button
            onClick={() => retry()}
            style={{ marginTop: "1.5rem", padding: "0.75rem 1.5rem", borderRadius: "0.5rem", border: 0, background: "#0F766E", color: "#fff", fontSize: "1rem", cursor: "pointer" }}
          >
            <span lang="en" style={{ display: "block" }}>{en("errors.tryAgain")}</span>
            <span lang="te" style={{ display: "block" }}>{te("errors.tryAgain")}</span>
          </button>
        </main>
      </body>
    </html>
  );
}
