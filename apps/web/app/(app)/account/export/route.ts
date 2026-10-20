import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Everything Aangan holds about the signed-in person (DPDP right of access), read with their own permissions. */
export async function GET() {
  const { supabase, user } = await requireUser();
  const [profile, memberships, consents, complaints, payments, bookings, inbox] = await Promise.all([
    supabase.from("profiles").select("full_name, email, preferred_lang, created_at").eq("id", user.id).maybeSingle(),
    supabase.from("memberships").select("relation, status, created_at, end_at, society:societies(name), unit:units(number, block:blocks(name)), roles:membership_roles(role)").eq("profile_id", user.id),
    supabase.from("consents").select("purpose, notice_version, granted_at, withdrawn_at").eq("profile_id", user.id),
    supabase.from("tickets").select("number, title, description, status, category_key, created_at, closed_at, rating").eq("raised_by", user.id).order("created_at"),
    supabase.from("utr_submissions").select("utr, amount_paise, paid_on, status, created_at").eq("submitted_by", user.id).order("created_at"),
    supabase.from("bookings").select("starts_at, ends_at, status, amenity:amenities(name)").eq("booked_by", user.id).order("starts_at"),
    supabase.from("inbox_items").select("kind, title, body, created_at, read_at").eq("profile_id", user.id).order("created_at", { ascending: false }).limit(500),
  ]);
  const body = {
    exported_at: new Date().toISOString(),
    account: { email: user.email, ...(profile.data ?? {}) },
    memberships: memberships.data ?? [],
    consents: consents.data ?? [],
    complaints_raised: complaints.data ?? [],
    payment_submissions: (payments.data ?? []).map((p) => ({ ...p, amount_rupees: Number(p.amount_paise) / 100 })),
    amenity_bookings: bookings.data ?? [],
    notifications: inbox.data ?? [],
    note: "Amounts are in paise (1 rupee = 100 paise) unless marked rupees. Records your society must keep, such as receipts and its accounts, are held by the society.",
  };
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="aangan-my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
