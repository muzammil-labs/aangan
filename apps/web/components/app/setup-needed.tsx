export function SetupNeeded() {
  return (
    <div className="rounded-xl border bg-card p-5 text-sm">
      <h2 className="text-base font-semibold">Supabase isn&apos;t connected yet</h2>
      <p className="mt-2 text-muted-foreground">
        Put a Supabase access token in <code>apps/web/.env.local</code> (<code>SUPABASE_ACCESS_TOKEN=</code>), run{" "}
        <code>npm run setup:supabase</code>, then restart the dev server. The script fills in everything else.
      </p>
    </div>
  );
}
