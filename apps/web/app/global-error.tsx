"use client";

// Last resort: replaces the whole page (including the root layout) if that layout itself fails. It can't rely on the
// app's stylesheet, so it carries its own minimal inline styles.
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#FAFAF7", color: "#1C1917" }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "4rem 1rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.75rem", margin: 0 }}>Aangan is having a problem</h1>
          <p style={{ maxWidth: "28rem", color: "#57534E" }}>Your data is safe. Please try again in a moment.</p>
          <button
            onClick={() => retry()}
            style={{ marginTop: "1.5rem", padding: "0.75rem 1.5rem", borderRadius: "0.5rem", border: 0, background: "#0F766E", color: "#fff", fontSize: "1rem", cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
