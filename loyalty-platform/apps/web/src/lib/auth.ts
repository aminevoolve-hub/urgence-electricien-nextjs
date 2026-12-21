import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "owner" | "admin" | "manager" | "cashier";

export type StaffContext = {
  userId: string;
  email: string | null;
  fullName: string | null;
  role: Role;
  username: string;
  organization: { id: string; slug: string; name: string; currency: string; timezone: string };
  branch: { id: string; name: string; code: string } | null;
  permissions: Set<string>;
  isOrgAdmin: boolean;
  /** all organizations this user works for (for the switcher) */
  organizations: { id: string; name: string }[];
};

export const ORG_COOKIE = "loyalty_org";

type MembershipRow = {
  organization_id: string;
  role: Role;
  username: string;
  branch_id: string | null;
  organizations: { id: string; slug: string; name: string; currency: string; timezone: string } | null;
  branches: { id: string; name: string; code: string } | null;
};

/** Resolves the signed-in staff member (cached per request). Returns null for non-staff. */
export const getStaffContext = cache(async (): Promise<StaffContext | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data: rows } = await supabase
    .from("memberships")
    .select("organization_id, role, username, branch_id, organizations(id, slug, name, currency, timezone), branches(id, name, code)")
    .eq("user_id", auth.user.id)
    .eq("is_active", true)
    .returns<MembershipRow[]>();
  if (!rows || rows.length === 0) return null;

  const wanted = (await cookies()).get(ORG_COOKIE)?.value;
  const m = rows.find((r) => r.organization_id === wanted) ?? rows[0];
  if (!m.organizations) return null;

  const [{ data: perms }, { data: profile }] = await Promise.all([
    supabase.from("role_permissions").select("permission_code").eq("role", m.role),
    supabase.from("profiles").select("full_name").eq("id", auth.user.id).maybeSingle(),
  ]);

  return {
    userId: auth.user.id,
    email: auth.user.email ?? null,
    fullName: profile?.full_name ?? null,
    role: m.role,
    username: m.username,
    organization: m.organizations,
    branch: m.branches,
    permissions: new Set((perms ?? []).map((p) => p.permission_code as string)),
    isOrgAdmin: m.role === "owner" || m.role === "admin",
    organizations: rows.filter((r) => r.organizations).map((r) => ({ id: r.organization_id, name: r.organizations!.name })),
  };
});

/** Use in pages/layouts/actions: redirects to /login or /forbidden. */
export async function requireStaff(permission?: string): Promise<StaffContext> {
  const ctx = await getStaffContext();
  if (!ctx) redirect("/login");
  if (permission && !ctx.permissions.has(permission)) redirect("/forbidden");
  return ctx;
}

/** Same check for route handlers: returns null instead of redirecting. */
export async function staffOrNull(permission?: string): Promise<StaffContext | null> {
  const ctx = await getStaffContext();
  if (!ctx) return null;
  if (permission && !ctx.permissions.has(permission)) return null;
  return ctx;
}

export function homeFor(ctx: StaffContext): string {
  return ctx.role === "cashier" ? "/cashier" : ctx.role === "manager" ? "/cashier" : "/admin";
}
