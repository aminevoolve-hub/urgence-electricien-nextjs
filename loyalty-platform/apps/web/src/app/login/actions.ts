"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStaffContext, homeFor } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { demoToken } from "@/lib/demo";

export type LoginState = { error?: string } | undefined;

const schema = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

/** Staff sign-in. Accepts an e-mail, or a username scoped to the default organization. */
export async function signIn(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "INVALID_CREDENTIALS" };
  const { identifier, password, next } = parsed.data;

  let email = identifier.toLowerCase();
  if (!email.includes("@")) {
    // username → e-mail, resolved with the service role (never exposed to the browser)
    const admin = createAdminClient();
    const { data: org } = await admin.from("organizations").select("id").eq("slug", publicEnv.defaultOrgSlug()).maybeSingle();
    const { data: m } = org
      ? await admin.from("memberships").select("user_id").eq("organization_id", org.id).eq("username", email).eq("is_active", true).maybeSingle()
      : { data: null };
    if (!m) return { error: "INVALID_CREDENTIALS" }; // same error as a wrong password: no username enumeration
    const { data: u } = await admin.auth.admin.getUserById(m.user_id);
    if (!u.user?.email) return { error: "INVALID_CREDENTIALS" };
    email = u.user.email;
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.status === 429 ? "RATE_LIMITED" : "INVALID_CREDENTIALS" };

  const ctx = await getStaffContext();
  if (!ctx) {
    await supabase.auth.signOut();
    return { error: "NOT_STAFF" };
  }
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  redirect(safeNext ?? homeFor(ctx));
}

/** One-click demo entry (no password). Only works while demoOpen(). */
export async function enterDemo(_: LoginState, form: FormData): Promise<LoginState> {
  const role = form.get("role") === "cashier" ? "cashier" : "admin";
  try {
    const token_hash = await demoToken(role);
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash, type: "email" });
    if (error) throw error;
  } catch (e) {
    console.error("[demo]", e);
    return { error: "UNKNOWN" };
  }
  redirect(role === "cashier" ? "/cashier" : "/admin");
}
