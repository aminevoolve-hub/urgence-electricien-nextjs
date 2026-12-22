import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";

/**
 * Open demo access: visitors enter the DEMO accounts without a password.
 * Needs both flags, so it cannot be switched on by accident on a real tenant.
 * Turn it off by removing DEMO_OPEN_ACCESS and redeploying.
 */
export const demoOpen = () => process.env.DEMO_OPEN_ACCESS === "true" && process.env.SEED_DEMO_DATA === "true";

export type DemoRole = "admin" | "cashier" | "customer";

/** @staff.invalid / @demo.local addresses are the ones RESET_DEMO_DATA removes. */
const ACCOUNTS = {
  admin: { email: "demo.admin.quince@staff.invalid", username: "demo.admin", fullName: "Démo Administration" },
  cashier: { email: "demo.caisse.quince@staff.invalid", username: "demo.caisse", fullName: "Démo Caisse" },
  customer: { email: "demo.client@demo.local", username: null, fullName: "Client Démo" },
} as const;

/** Makes sure the shared demo account exists and returns a single-use sign-in token for it. */
export async function demoToken(role: DemoRole): Promise<string> {
  if (!demoOpen()) throw new Error("DEMO_CLOSED");
  const db = createAdminClient();
  const account = ACCOUNTS[role];
  const slug = publicEnv.defaultOrgSlug();

  const { error: createError } = await db.auth.admin.createUser({
    email: account.email,
    email_confirm: true,
    user_metadata: role === "customer"
      ? { account_type: "customer", org_slug: slug, full_name: account.fullName, locale: "fr" }
      : { account_type: "staff", full_name: account.fullName },
  });
  if (createError && createError.code !== "email_exists") throw createError;

  const { data: link, error: linkError } = await db.auth.admin.generateLink({ type: "magiclink", email: account.email });
  if (linkError) throw linkError;

  if (account.username) {
    const { data: org, error: orgError } = await db.from("organizations").select("id").eq("slug", slug).single();
    if (orgError) throw orgError;
    const { data: branch } = role === "cashier"
      ? await db.from("branches").select("id").eq("organization_id", org.id).order("code").limit(1).single()
      : { data: null };
    // Upsert: a visitor may have deactivated the demo member from the dashboard.
    const { error } = await db.from("memberships").upsert(
      { organization_id: org.id, user_id: link.user.id, role, branch_id: branch?.id ?? null, username: account.username, is_active: true },
      { onConflict: "organization_id,user_id" },
    );
    if (error) throw error;
  }
  return link.properties.hashed_token;
}
