export function SetupNeeded() {
  return (
    <div className="rounded-xl border bg-card p-5 text-sm">
      <h2 className="text-base font-semibold">Supabase isn&apos;t connected yet</h2>
      <p className="mt-2 text-muted-foreground">
        Add <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> and{" "}
        <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>apps/web/.env.local</code>, then restart the dev server.
      </p>
    </div>
  );
}
