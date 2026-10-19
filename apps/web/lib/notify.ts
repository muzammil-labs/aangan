import { absoluteUrl, emailFrom } from "@aangan/config";
import { createAdminClient } from "@/lib/supabase/admin";

// Email alerts (docs/specs/architecture.md §5.3). The in-app inbox is always written by the database;
// email is an extra channel that switches on when RESEND_API_KEY is set. Never throws.

export async function sendEmail(to: string, subject: string, text: string, link?: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: emailFrom(),
        to,
        subject,
        text: `${text}${link ? `\n\nOpen in Aangan: ${absoluteUrl(link)}` : ""}\n\n— Aangan`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    console.error("email send failed");
    return false;
  }
}

/** Emails a set of people (by profile id), skipping anyone without an email. Capped to protect the free quota. */
export async function emailProfiles(profileIds: string[], subject: string, text: string, link?: string, cap = 50) {
  if (!process.env.RESEND_API_KEY || profileIds.length === 0) return;
  const { data } = await createAdminClient().from("profiles").select("email").in("id", profileIds.slice(0, cap));
  await Promise.all((data ?? []).filter((p) => p.email).map((p) => sendEmail(p.email as string, subject, text, link)));
}

/** Profile ids of active members of a society who hold a permission (e.g. tickets.manage). */
export async function profilesWithPermission(societyId: string, permission: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data: roles } = await admin.from("role_permissions").select("role").eq("permission", permission);
  if (!roles?.length) return [];
  const { data } = await admin
    .from("membership_roles")
    .select("membership:memberships!inner(profile_id, society_id, status)")
    .in("role", roles.map((r) => r.role))
    .eq("membership.society_id", societyId)
    .eq("membership.status", "active");
  const ids = (data ?? []).map((r) => (r.membership as unknown as { profile_id: string }).profile_id);
  return [...new Set(ids)];
}
